import { useCallback, useEffect, useRef, useState } from 'react';
import type { User } from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import {
  DEFAULT_CANTEEN_MENU,
  DEFAULT_SETTINGS,
  DEFAULT_STATIONS,
} from '../data/defaults';
import {
  db,
  handleFirestoreError,
  OperationType,
  sanitizeDocumentId,
  truncateString,
} from '../lib/firebase';
import {
  ActiveSession,
  CanteenItem,
  ClubSettings,
  CompletedTransaction,
  PaymentMethod,
  Ps5Mode,
  RateSegment,
  SegmentChargeSummary,
  SessionCanteenOrder,
  Station,
} from '../types/pos';
import {
  computeSessionMetrics,
  getPs5TierRates,
  getSegmentLabel,
  getStationRate,
} from '../utils/billing';

export interface CloudSyncStatus {
  configured: boolean;
  connected: boolean;
  syncing: boolean;
  dbName: string;
  lastSyncedAt: number | null;
  message?: string;
}

// Legacy alias kept for SettingsDrawer prop typing
export type AtlasSyncStatus = CloudSyncStatus;

export interface CheckoutPayload {
  stationId: string;
  frozenAt: number;
  discountType: 'flat' | 'percent';
  discountValue: number;
  paymentMethod: PaymentMethod;
  customerName: string;
}

function makeSafeId(prefix: string): string {
  return sanitizeDocumentId(
    `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    prefix,
  );
}

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return (
    value !== null &&
    typeof value === 'object' &&
    Object.getPrototypeOf(value) === Object.prototype
  );
}

/**
 * Recursively strips `undefined` properties from plain objects/arrays while
 * leaving Firestore FieldValue sentinels (e.g. serverTimestamp()) untouched.
 */
function stripUndefined<T>(value: T): T {
  if (Array.isArray(value)) {
    return value.map((item) => stripUndefined(item)) as unknown as T;
  }
  if (isPlainObject(value)) {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value)) {
      if (v !== undefined) {
        out[k] = stripUndefined(v);
      }
    }
    return out as T;
  }
  return value;
}

async function deleteRefsInChunks(
  refs: Array<ReturnType<typeof doc>>,
  chunkSize = 12,
): Promise<void> {
  for (let i = 0; i < refs.length; i += chunkSize) {
    const slice = refs.slice(i, i + chunkSize);
    if (slice.length === 0) continue;
    const batch = writeBatch(db);
    slice.forEach((ref) => batch.delete(ref));
    await batch.commit();
  }
}

function normalizeStationFromDoc(data: Record<string, unknown>, docId: string): Station {
  const type = data.type === 'ps5' ? 'ps5' : 'snooker';
  const billingUnit = data.billingUnit === 'hour' ? 'hour' : 'minute';
  const rate = typeof data.rate === 'number' && data.rate > 0 ? data.rate : type === 'ps5' ? 100 : 4;
  const rawPs5 = data.ps5Rates as Record<string, unknown> | undefined;
  const baseStation: Station = {
    id: typeof data.id === 'string' && data.id ? data.id : docId,
    name: typeof data.name === 'string' && data.name ? data.name : 'Station',
    subtitle: typeof data.subtitle === 'string' && data.subtitle ? data.subtitle : undefined,
    type,
    billingUnit,
    rate,
  };
  if (type === 'ps5') {
    const tiers = getPs5TierRates({
      ...baseStation,
      ps5Rates:
        rawPs5 &&
        typeof rawPs5['1p'] === 'number' &&
        typeof rawPs5['2p'] === 'number' &&
        typeof rawPs5['3p'] === 'number' &&
        typeof rawPs5['4p'] === 'number'
          ? {
              '1p': rawPs5['1p'],
              '2p': rawPs5['2p'],
              '3p': rawPs5['3p'],
              '4p': rawPs5['4p'],
            }
          : undefined,
    });
    return { ...baseStation, rate: tiers['1p'], ps5Rates: tiers };
  }
  return baseStation;
}

function normalizeSessionFromDoc(data: Record<string, unknown>, docId: string): ActiveSession {
  const prepaidMinutes =
    typeof data.prepaidMinutes === 'number' && data.prepaidMinutes > 0
      ? data.prepaidMinutes
      : null;
  const rawMode = data.ps5Mode;
  const ps5Mode: Ps5Mode =
    rawMode === '1p' || rawMode === '2p' || rawMode === '3p' || rawMode === '4p' ? rawMode : '1p';

  return {
    id: typeof data.id === 'string' && data.id ? data.id : docId,
    stationId: typeof data.stationId === 'string' && data.stationId ? data.stationId : docId,
    startedAt: typeof data.startedAt === 'number' ? data.startedAt : Date.now(),
    status: data.status === 'paused' ? 'paused' : 'running',
    pausedAt: typeof data.pausedAt === 'number' ? data.pausedAt : null,
    totalPausedMs: typeof data.totalPausedMs === 'number' ? data.totalPausedMs : 0,
    durationLimitMinutes: data.mode === 'prepaid' ? prepaidMinutes : null,
    ps5Mode,
    segments: Array.isArray(data.segments) ? (data.segments as RateSegment[]) : [],
    canteenOrders: Array.isArray(data.canteenOrder)
      ? (data.canteenOrder as SessionCanteenOrder[])
      : [],
    customerName: typeof data.customerName === 'string' ? data.customerName : '',
  };
}

function normalizeTransactionFromDoc(
  data: Record<string, unknown>,
  docId: string,
): CompletedTransaction {
  return {
    id: typeof data.id === 'string' && data.id ? data.id : docId,
    receiptNumber: typeof data.receiptNumber === 'string' ? data.receiptNumber : 'RCP',
    stationId: typeof data.stationId === 'string' ? data.stationId : '',
    stationName: typeof data.stationName === 'string' ? data.stationName : 'Station',
    stationType: data.stationType === 'ps5' ? 'ps5' : 'snooker',
    startedAt: typeof data.startedAt === 'number' ? data.startedAt : 0,
    endedAt: typeof data.completedAt === 'number' ? data.completedAt : 0,
    activeDurationMs: typeof data.activeDurationMs === 'number' ? data.activeDurationMs : 0,
    pausedDurationMs: typeof data.totalPausedMs === 'number' ? data.totalPausedMs : 0,
    durationLimitMinutes:
      typeof data.durationLimitMinutes === 'number' ? data.durationLimitMinutes : null,
    wasOvertime: Boolean(data.wasOvertime),
    segmentBreakdown: Array.isArray(data.segments)
      ? (data.segments as SegmentChargeSummary[])
      : [],
    timeCharge: typeof data.timeCharge === 'number' ? data.timeCharge : 0,
    canteenOrders: Array.isArray(data.canteenOrder)
      ? (data.canteenOrder as SessionCanteenOrder[])
      : [],
    canteenCharge: typeof data.canteenCharge === 'number' ? data.canteenCharge : 0,
    subtotal: typeof data.subtotal === 'number' ? data.subtotal : 0,
    discountType: data.discountType === 'percent' ? 'percent' : 'flat',
    discountValue: typeof data.discountValue === 'number' ? data.discountValue : 0,
    discountAmount: typeof data.discount === 'number' ? data.discount : 0,
    totalAmount: typeof data.totalAmount === 'number' ? data.totalAmount : 0,
    paymentMethod:
      data.paymentMethod === 'upi' || data.paymentMethod === 'card' ? data.paymentMethod : 'cash',
    customerName: typeof data.customerName === 'string' ? data.customerName : '',
    completedAt: typeof data.completedAt === 'number' ? data.completedAt : 0,
  };
}

export function usePosStore(user: User | null, preferredClubName?: string) {
  const [stations, setStations] = useState<Station[]>([]);
  const [canteenMenu, setCanteenMenu] = useState<CanteenItem[]>([]);
  const [activeSessions, setActiveSessions] = useState<Record<string, ActiveSession>>({});
  const [transactions, setTransactions] = useState<CompletedTransaction[]>([]);
  const [settings, setSettings] = useState<ClubSettings>(DEFAULT_SETTINGS);
  const [loadingWorkspace, setLoadingWorkspace] = useState<boolean>(false);
  const [storeError, setStoreError] = useState<Error | null>(null);
  const [now, setNow] = useState<number>(() => Date.now());
  const [dbStatus, setDbStatus] = useState<CloudSyncStatus>({
    configured: true,
    connected: false,
    syncing: false,
    dbName: 'Private Cloud Workspace',
    lastSyncedAt: null,
  });

  // Re-throw fatal Firestore errors into React ErrorBoundary during render
  if (storeError) {
    throw storeError;
  }

  // Keep fresh refs for synchronous optimistic callbacks
  const stationsRef = useRef(stations);
  stationsRef.current = stations;
  const activeSessionsRef = useRef(activeSessions);
  activeSessionsRef.current = activeSessions;
  const canteenMenuRef = useRef(canteenMenu);
  canteenMenuRef.current = canteenMenu;
  const settingsRef = useRef(settings);
  settingsRef.current = settings;

  // Live 1-second wall-clock heartbeat for accurate real-time timers
  useEffect(() => {
    const interval = window.setInterval(() => {
      setNow(Date.now());
    }, 1000);
    return () => window.clearInterval(interval);
  }, []);

  const uid = user && user.emailVerified ? user.uid : null;

  // Keep preferredClubName in a ref so auth onboarding uses it without re-subscribing listeners
  const preferredClubNameRef = useRef(preferredClubName);
  preferredClubNameRef.current = preferredClubName;

  // Auto-onboarding + real-time multi-device Firestore listeners
  useEffect(() => {
    if (!uid || !user) {
      setStations([]);
      setCanteenMenu([]);
      setActiveSessions({});
      setTransactions([]);
      setSettings(DEFAULT_SETTINGS);
      setLoadingWorkspace(false);
      setDbStatus({
        configured: true,
        connected: false,
        syncing: false,
        dbName: 'Private Cloud Workspace',
        lastSyncedAt: null,
      });
      return;
    }

    let cancelled = false;
    const unsubscribers: Array<() => void> = [];
    setLoadingWorkspace(true);
    setDbStatus((prev) => ({ ...prev, syncing: true }));

    async function bootstrapAndSubscribe() {
      const userDocPath = `users/${uid}`;
      const userRef = doc(db, 'users', uid!);

      try {
        const profileSnap = await getDoc(userRef);
        let needsOnboarding = false;

        if (!profileSnap.exists()) {
          // Step 1: Create tenant root profile FIRST so subsequent subcollection creates
          // pass tenantExists(userId) in a single rule check (well under Firestore's 20-call batch cap).
          const clubName =
            truncateString(preferredClubNameRef.current || DEFAULT_SETTINGS.clubName, 80) ||
            DEFAULT_SETTINGS.clubName;
          const displayName =
            truncateString(
              user!.displayName || user!.email?.split('@')[0] || 'Lounge Owner',
              80,
            ) || 'Lounge Owner';
          const email = truncateString(user!.email || '', 254);

          try {
            await setDoc(userRef, {
              uid: uid!,
              email,
              displayName,
              clubName,
              clubSubtitle: truncateString(DEFAULT_SETTINGS.clubSubtitle, 120),
              receiptFooter: truncateString(DEFAULT_SETTINGS.receiptFooter, 200),
              roundingIncrement: DEFAULT_SETTINGS.roundingIncrement,
              nextReceiptSeq: DEFAULT_SETTINGS.nextReceiptSeq,
              onboardingComplete: false,
              createdAt: serverTimestamp(),
              updatedAt: serverTimestamp(),
            });
            needsOnboarding = true;
          } catch (createErr) {
            const recheck = await getDoc(userRef);
            if (!recheck.exists()) {
              throw createErr;
            }
            needsOnboarding = recheck.data()?.onboardingComplete === false;
          }
        } else if (profileSnap.data()?.onboardingComplete === false) {
          needsOnboarding = true;
        }

        if (needsOnboarding) {
          const [existingStations, existingCanteen] = await Promise.all([
            getDocs(query(collection(db, 'users', uid!, 'stations'), where('userId', '==', uid!))),
            getDocs(
              query(collection(db, 'users', uid!, 'canteen_items'), where('userId', '==', uid!)),
            ),
          ]);

          // Step 2: Seed default Snooker tables & PS5 setups (5 docs = 5 exists() checks)
          if (existingStations.empty) {
            const stationsBatch = writeBatch(db);
            DEFAULT_STATIONS.forEach((st, idx) => {
              const stRef = doc(db, 'users', uid!, 'stations', st.id);
              const payload: Record<string, unknown> = {
                id: st.id,
                userId: uid!,
                name: truncateString(st.name, 60),
                type: st.type,
                billingUnit: st.billingUnit,
                rate: st.rate,
                order: idx,
                createdAt: serverTimestamp(),
                updatedAt: serverTimestamp(),
              };
              if (st.subtitle) payload.subtitle = truncateString(st.subtitle, 80);
              if (st.type === 'ps5' && st.ps5Rates) payload.ps5Rates = st.ps5Rates;
              stationsBatch.set(stRef, payload);
            });
            await stationsBatch.commit();
          }

          // Step 3: Seed default canteen items (6 docs = 6 exists() checks)
          if (existingCanteen.empty) {
            const canteenBatch = writeBatch(db);
            DEFAULT_CANTEEN_MENU.forEach((item, idx) => {
              const itemRef = doc(db, 'users', uid!, 'canteen_items', item.id);
              canteenBatch.set(itemRef, {
                id: item.id,
                userId: uid!,
                name: truncateString(item.name, 60),
                price: item.price,
                category: item.category,
                order: idx,
                createdAt: serverTimestamp(),
                updatedAt: serverTimestamp(),
              });
            });
            await canteenBatch.commit();
          }

          // Step 4: Mark tenant onboarding complete
          await updateDoc(userRef, {
            onboardingComplete: true,
            updatedAt: serverTimestamp(),
          });
        }
      } catch (err) {
        if (!cancelled) {
          try {
            handleFirestoreError(err, OperationType.WRITE, userDocPath);
          } catch (wrapped) {
            setStoreError(wrapped as Error);
          }
        }
        return;
      }

      if (cancelled) return;

      const handleSnapshotErr = (err: unknown, path: string, op: OperationType) => {
        if (cancelled) return;
        try {
          handleFirestoreError(err, op, path);
        } catch (wrapped) {
          setStoreError(wrapped as Error);
        }
      };

      // 1. Tenant profile & club settings listener
      unsubscribers.push(
        onSnapshot(
          userRef,
          (snap) => {
            if (!snap.exists()) return;
            const d = snap.data();
            setSettings({
              clubName: typeof d.clubName === 'string' && d.clubName ? d.clubName : DEFAULT_SETTINGS.clubName,
              clubSubtitle: typeof d.clubSubtitle === 'string' ? d.clubSubtitle : DEFAULT_SETTINGS.clubSubtitle,
              receiptFooter: typeof d.receiptFooter === 'string' ? d.receiptFooter : DEFAULT_SETTINGS.receiptFooter,
              roundingIncrement:
                d.roundingIncrement === 5 || d.roundingIncrement === 10 ? d.roundingIncrement : 1,
              nextReceiptSeq:
                typeof d.nextReceiptSeq === 'number' && d.nextReceiptSeq >= 1
                  ? d.nextReceiptSeq
                  : DEFAULT_SETTINGS.nextReceiptSeq,
            });
            setDbStatus({
              configured: true,
              connected: true,
              syncing: false,
              dbName: typeof d.clubName === 'string' && d.clubName ? d.clubName : 'Private Cloud Workspace',
              lastSyncedAt: Date.now(),
            });
            setLoadingWorkspace(false);
          },
          (err) => handleSnapshotErr(err, userDocPath, OperationType.GET),
        ),
      );

      // 2. Stations real-time listener (explicit userId query enforces strict tenant isolation)
      const stationsPath = `users/${uid}/stations`;
      unsubscribers.push(
        onSnapshot(
          query(collection(db, 'users', uid!, 'stations'), where('userId', '==', uid!)),
          (snap) => {
            const list = snap.docs
              .map((d) => ({
                order: typeof d.data().order === 'number' ? d.data().order : 999,
                station: normalizeStationFromDoc(d.data(), d.id),
              }))
              .sort((a, b) => a.order - b.order)
              .map((entry) => entry.station);
            setStations(list);
          },
          (err) => handleSnapshotErr(err, stationsPath, OperationType.LIST),
        ),
      );

      // 3. Canteen Menu real-time listener
      const canteenPath = `users/${uid}/canteen_items`;
      unsubscribers.push(
        onSnapshot(
          query(collection(db, 'users', uid!, 'canteen_items'), where('userId', '==', uid!)),
          (snap) => {
            const list: CanteenItem[] = snap.docs
              .map((d) => {
                const raw = d.data();
                return {
                  order: typeof raw.order === 'number' ? raw.order : 999,
                  item: {
                    id: typeof raw.id === 'string' && raw.id ? raw.id : d.id,
                    name: typeof raw.name === 'string' ? raw.name : 'Item',
                    price: typeof raw.price === 'number' ? raw.price : 0,
                    category: (raw.category === 'snacks' ? 'snacks' : 'drinks') as
                      | 'drinks'
                      | 'snacks',
                  },
                };
              })
              .sort((a, b) => a.order - b.order)
              .map((entry) => entry.item);
            setCanteenMenu(list);
          },
          (err) => handleSnapshotErr(err, canteenPath, OperationType.LIST),
        ),
      );

      // 4. Active Floor Sessions real-time listener (synced across counter PC + owner's phone!)
      const sessionsPath = `users/${uid}/active_sessions`;
      unsubscribers.push(
        onSnapshot(
          query(collection(db, 'users', uid!, 'active_sessions'), where('userId', '==', uid!)),
          (snap) => {
            const next: Record<string, ActiveSession> = {};
            for (const d of snap.docs) {
              const session = normalizeSessionFromDoc(d.data(), d.id);
              next[session.stationId] = session;
            }
            setActiveSessions(next);
          },
          (err) => handleSnapshotErr(err, sessionsPath, OperationType.LIST),
        ),
      );

      // 5. Completed Transactions real-time listener (Daily Sales Ledger)
      const txPath = `users/${uid}/transactions`;
      unsubscribers.push(
        onSnapshot(
          query(collection(db, 'users', uid!, 'transactions'), where('userId', '==', uid!)),
          (snap) => {
            const list = snap.docs
              .map((d) => normalizeTransactionFromDoc(d.data(), d.id))
              .sort((a, b) => b.completedAt - a.completedAt);
            setTransactions(list);
          },
          (err) => handleSnapshotErr(err, txPath, OperationType.LIST),
        ),
      );
    }

    void bootstrapAndSubscribe();

    return () => {
      cancelled = true;
      unsubscribers.forEach((u) => u());
    };
  }, [uid, user]);

  const runSafeWrite = useCallback(
    (op: OperationType, path: string, fn: () => Promise<void>) => {
      void fn().catch((err) => {
        try {
          handleFirestoreError(err, op, path);
        } catch (wrapped) {
          setStoreError(wrapped as Error);
        }
      });
    },
    [],
  );

  // --- Session Lifecycle Actions ---

  const startSession = useCallback(
    (
      stationId: string,
      options?: { durationLimitMinutes?: number | null; ps5Mode?: Ps5Mode },
    ) => {
      if (!uid) return;
      const station = stationsRef.current.find((s) => s.id === stationId);
      if (!station || activeSessionsRef.current[stationId]) return;

      const startTs = Date.now();
      const ps5Mode: Ps5Mode = options?.ps5Mode ?? '1p';
      const activeRate = getStationRate(station, ps5Mode);
      const label = getSegmentLabel(station, ps5Mode);

      const initialSegment: RateSegment = stripUndefined({
        id: makeSafeId('seg'),
        stationId: station.id,
        stationName: truncateString(station.name, 60),
        startedAt: startTs,
        endedAt: null,
        rate: activeRate,
        billingUnit: station.billingUnit,
        label,
        ...(station.type === 'ps5' ? { ps5Mode } : {}),
      });

      const prepaidMinutes =
        options?.durationLimitMinutes && options.durationLimitMinutes > 0
          ? Math.min(1440, options.durationLimitMinutes)
          : 0;

      const sessionId = makeSafeId('sess');
      const path = `users/${uid}/active_sessions/${stationId}`;

      runSafeWrite(OperationType.CREATE, path, async () => {
        await setDoc(
          doc(db, 'users', uid, 'active_sessions', stationId),
          stripUndefined({
            id: sessionId,
            userId: uid,
            stationId,
            mode: prepaidMinutes > 0 ? 'prepaid' : 'open',
            status: 'running',
            startedAt: startTs,
            startedAtIso: new Date(startTs).toISOString(),
            prepaidMinutes,
            pausedAt: null,
            totalPausedMs: 0,
            ps5Mode: station.type === 'ps5' ? ps5Mode : null,
            segments: [initialSegment],
            canteenOrder: [],
            customerName: '',
            customerPhone: '',
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          }),
        );
      });
    },
    [uid, runSafeWrite],
  );

  const pauseSession = useCallback(
    (stationId: string) => {
      if (!uid) return;
      const session = activeSessionsRef.current[stationId];
      if (!session || session.status === 'paused') return;

      const pauseTs = Date.now();
      const path = `users/${uid}/active_sessions/${stationId}`;
      runSafeWrite(OperationType.UPDATE, path, async () => {
        await updateDoc(doc(db, 'users', uid, 'active_sessions', stationId), {
          status: 'paused',
          pausedAt: pauseTs,
          totalPausedMs: session.totalPausedMs,
          updatedAt: serverTimestamp(),
        });
      });
    },
    [uid, runSafeWrite],
  );

  const resumeSession = useCallback(
    (stationId: string) => {
      if (!uid) return;
      const session = activeSessionsRef.current[stationId];
      if (!session || session.status !== 'paused') return;

      const resumeTs = Date.now();
      const pausedDelta = session.pausedAt ? Math.max(0, resumeTs - session.pausedAt) : 0;
      const path = `users/${uid}/active_sessions/${stationId}`;

      runSafeWrite(OperationType.UPDATE, path, async () => {
        await updateDoc(doc(db, 'users', uid, 'active_sessions', stationId), {
          status: 'running',
          pausedAt: null,
          totalPausedMs: session.totalPausedMs + pausedDelta,
          updatedAt: serverTimestamp(),
        });
      });
    },
    [uid, runSafeWrite],
  );

  const togglePs5Mode = useCallback(
    (stationId: string, nextMode: Ps5Mode) => {
      if (!uid) return;
      const station = stationsRef.current.find((s) => s.id === stationId);
      const session = activeSessionsRef.current[stationId];
      if (!station || station.type !== 'ps5' || !session || session.ps5Mode === nextMode) return;

      const switchTs = session.status === 'paused' && session.pausedAt ? session.pausedAt : Date.now();
      const nextRate = getStationRate(station, nextMode);
      const closedSegments = session.segments
        .map((seg, idx) =>
          idx === session.segments.length - 1 && seg.endedAt === null
            ? { ...seg, endedAt: switchTs }
            : seg,
        )
        .slice(-99);

      const newSegment: RateSegment = {
        id: makeSafeId('seg'),
        stationId: station.id,
        stationName: truncateString(station.name, 60),
        startedAt: switchTs,
        endedAt: null,
        rate: nextRate,
        billingUnit: station.billingUnit,
        label: getSegmentLabel(station, nextMode),
        ps5Mode: nextMode,
      };

      const path = `users/${uid}/active_sessions/${stationId}`;
      runSafeWrite(OperationType.UPDATE, path, async () => {
        await updateDoc(doc(db, 'users', uid, 'active_sessions', stationId), {
          ps5Mode: nextMode,
          segments: stripUndefined([...closedSegments, newSegment]),
          updatedAt: serverTimestamp(),
        });
      });
    },
    [uid, runSafeWrite],
  );

  const extendPrepaidTime = useCallback(
    (stationId: string, additionalMinutes: number | null) => {
      if (!uid) return;
      const session = activeSessionsRef.current[stationId];
      if (!session || session.durationLimitMinutes === null) return;

      const nextMinutes =
        additionalMinutes === null
          ? 0
          : Math.min(1440, Math.max(0, session.durationLimitMinutes + additionalMinutes));
      const path = `users/${uid}/active_sessions/${stationId}`;
      runSafeWrite(OperationType.UPDATE, path, async () => {
        await updateDoc(doc(db, 'users', uid, 'active_sessions', stationId), {
          prepaidMinutes: nextMinutes,
          updatedAt: serverTimestamp(),
        });
      });
    },
    [uid, runSafeWrite],
  );

  const transferSession = useCallback(
    (fromStationId: string, toStationId: string): boolean => {
      if (!uid || fromStationId === toStationId) return false;
      const session = activeSessionsRef.current[fromStationId];
      const targetStation = stationsRef.current.find((s) => s.id === toStationId);
      if (!session || !targetStation || activeSessionsRef.current[toStationId]) return false;

      const transferTs =
        session.status === 'paused' && session.pausedAt ? session.pausedAt : Date.now();
      const targetMode: Ps5Mode = targetStation.type === 'ps5' ? session.ps5Mode : '1p';
      const targetRate = getStationRate(targetStation, targetMode);
      const targetLabel = getSegmentLabel(targetStation, targetMode);

      const closedSegments = session.segments
        .map((seg, idx) =>
          idx === session.segments.length - 1 && seg.endedAt === null
            ? { ...seg, endedAt: transferTs }
            : seg,
        )
        .slice(-99);

      const newSegment: RateSegment = stripUndefined({
        id: makeSafeId('seg'),
        stationId: targetStation.id,
        stationName: truncateString(targetStation.name, 60),
        startedAt: transferTs,
        endedAt: null,
        rate: targetRate,
        billingUnit: targetStation.billingUnit,
        label: targetLabel,
        ...(targetStation.type === 'ps5' ? { ps5Mode: targetMode } : {}),
      });

      const prepaidMinutes = session.durationLimitMinutes ?? 0;
      const path = `users/${uid}/active_sessions/${toStationId}`;

      runSafeWrite(OperationType.WRITE, path, async () => {
        const batch = writeBatch(db);
        batch.set(
          doc(db, 'users', uid, 'active_sessions', toStationId),
          stripUndefined({
            id: session.id,
            userId: uid,
            stationId: toStationId,
            mode: prepaidMinutes > 0 ? 'prepaid' : 'open',
            status: session.status,
            startedAt: session.startedAt,
            startedAtIso: new Date(session.startedAt).toISOString(),
            prepaidMinutes,
            pausedAt: session.pausedAt,
            totalPausedMs: session.totalPausedMs,
            ps5Mode: targetStation.type === 'ps5' ? targetMode : null,
            segments: stripUndefined([...closedSegments, newSegment]),
            canteenOrder: stripUndefined(session.canteenOrders.slice(0, 100)),
            customerName: truncateString(session.customerName, 80),
            customerPhone: '',
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          }),
        );
        batch.delete(doc(db, 'users', uid, 'active_sessions', fromStationId));
        await batch.commit();
      });

      return true;
    },
    [uid, runSafeWrite],
  );

  // --- Canteen Add-on Actions ---

  const addCanteenItem = useCallback(
    (stationId: string, item: CanteenItem, delta = 1) => {
      if (!uid) return;
      const session = activeSessionsRef.current[stationId];
      if (!session) return;

      const existing = session.canteenOrders.find((o) => o.itemId === item.id);
      let nextOrders: SessionCanteenOrder[];
      if (existing) {
        const nextQty = existing.quantity + delta;
        nextOrders =
          nextQty <= 0
            ? session.canteenOrders.filter((o) => o.itemId !== item.id)
            : session.canteenOrders.map((o) =>
                o.itemId === item.id ? { ...o, quantity: nextQty } : o,
              );
      } else if (delta > 0) {
        nextOrders = [
          ...session.canteenOrders,
          { itemId: item.id, name: item.name, unitPrice: item.price, quantity: delta },
        ].slice(0, 100);
      } else {
        return;
      }

      const path = `users/${uid}/active_sessions/${stationId}`;
      runSafeWrite(OperationType.UPDATE, path, async () => {
        await updateDoc(doc(db, 'users', uid, 'active_sessions', stationId), {
          canteenOrder: nextOrders,
          updatedAt: serverTimestamp(),
        });
      });
    },
    [uid, runSafeWrite],
  );

  const updateCanteenQty = useCallback(
    (stationId: string, itemId: string, delta: number) => {
      if (!uid) return;
      const session = activeSessionsRef.current[stationId];
      if (!session) return;

      const nextOrders = session.canteenOrders
        .map((o) => (o.itemId === itemId ? { ...o, quantity: o.quantity + delta } : o))
        .filter((o) => o.quantity > 0);

      const path = `users/${uid}/active_sessions/${stationId}`;
      runSafeWrite(OperationType.UPDATE, path, async () => {
        await updateDoc(doc(db, 'users', uid, 'active_sessions', stationId), {
          canteenOrder: nextOrders,
          updatedAt: serverTimestamp(),
        });
      });
    },
    [uid, runSafeWrite],
  );

  const updateSessionCustomer = useCallback(
    (stationId: string, customerName: string) => {
      if (!uid || !activeSessionsRef.current[stationId]) return;
      const path = `users/${uid}/active_sessions/${stationId}`;
      runSafeWrite(OperationType.UPDATE, path, async () => {
        await updateDoc(doc(db, 'users', uid, 'active_sessions', stationId), {
          customerName: truncateString(customerName, 80),
          customerPhone: '',
          updatedAt: serverTimestamp(),
        });
      });
    },
    [uid, runSafeWrite],
  );

  // --- Atomic Checkout & Receipt Persistence ---

  const completeCheckout = useCallback(
    (payload: CheckoutPayload): CompletedTransaction | null => {
      if (!uid) return null;
      const session = activeSessionsRef.current[payload.stationId];
      const station = stationsRef.current.find((s) => s.id === payload.stationId);
      if (!session || !station) return null;

      const metrics = computeSessionMetrics(
        session,
        payload.frozenAt,
        settingsRef.current.roundingIncrement,
      );
      const subtotal = metrics.timeCharge + metrics.canteenCharge;
      const discountAmount =
        payload.discountType === 'percent'
          ? Math.min(subtotal, Math.round((subtotal * Math.max(0, payload.discountValue)) / 100))
          : Math.min(subtotal, Math.max(0, Math.round(payload.discountValue)));
      const totalAmount = Math.max(0, subtotal - discountAmount);

      const currentSeq = settingsRef.current.nextReceiptSeq;
      const receiptNumber = `CC-${currentSeq}`;
      const txId = makeSafeId('tx');
      const completedAt = Math.max(session.startedAt, Date.now());
      const customerName = truncateString(payload.customerName, 80);

      const transaction: CompletedTransaction = {
        id: txId,
        receiptNumber,
        stationId: station.id,
        stationName: truncateString(station.name, 60),
        stationType: station.type,
        startedAt: session.startedAt,
        endedAt: completedAt,
        activeDurationMs: Math.max(0, Math.round(metrics.activeDurationMs)),
        pausedDurationMs: Math.max(0, Math.round(metrics.pausedDurationMs)),
        durationLimitMinutes: session.durationLimitMinutes,
        wasOvertime: metrics.isOvertime,
        segmentBreakdown: metrics.segmentBreakdown.slice(0, 100),
        timeCharge: metrics.timeCharge,
        canteenOrders: session.canteenOrders.slice(0, 100),
        canteenCharge: metrics.canteenCharge,
        subtotal,
        discountType: payload.discountType,
        discountValue: Math.max(0, payload.discountValue),
        discountAmount,
        totalAmount,
        paymentMethod: payload.paymentMethod,
        customerName,
        completedAt,
      };

      const safeSegments =
        transaction.segmentBreakdown.length > 0
          ? stripUndefined(transaction.segmentBreakdown)
          : [
              {
                label: station.type === 'ps5' ? 'PS5 Session' : 'Snooker Table',
                stationName: transaction.stationName,
                rate: station.rate,
                billingUnit: station.billingUnit,
                durationMs: transaction.activeDurationMs,
                amount: transaction.timeCharge,
              },
            ];

      const path = `users/${uid}/transactions/${txId}`;
      runSafeWrite(OperationType.WRITE, path, async () => {
        const batch = writeBatch(db);
        batch.set(
          doc(db, 'users', uid, 'transactions', txId),
          stripUndefined({
            id: txId,
            userId: uid,
            receiptNumber: truncateString(receiptNumber, 32),
            stationId: station.id,
            stationName: transaction.stationName,
            stationType: station.type,
            mode: session.durationLimitMinutes ? 'prepaid' : 'open',
            startedAt: session.startedAt,
            startedAtIso: new Date(session.startedAt).toISOString(),
            completedAt,
            completedAtIso: new Date(completedAt).toISOString(),
            activeDurationMs: transaction.activeDurationMs,
            totalPausedMs: transaction.pausedDurationMs,
            segments: safeSegments,
            canteenOrder: stripUndefined(transaction.canteenOrders),
            timeCharge: transaction.timeCharge,
            canteenCharge: transaction.canteenCharge,
            subtotal: transaction.subtotal,
            discountType: transaction.discountType,
            discountValue: transaction.discountValue,
            discount: transaction.discountAmount,
            totalAmount: transaction.totalAmount,
            durationLimitMinutes: transaction.durationLimitMinutes,
            wasOvertime: transaction.wasOvertime,
            paymentMethod: transaction.paymentMethod,
            customerName,
            customerPhone: '',
            status: 'completed',
            createdAt: serverTimestamp(),
          }),
        );
        batch.delete(doc(db, 'users', uid, 'active_sessions', payload.stationId));
        batch.update(doc(db, 'users', uid), {
          nextReceiptSeq: Math.min(99999999, currentSeq + 1),
          updatedAt: serverTimestamp(),
        });
        await batch.commit();
      });

      return transaction;
    },
    [uid, runSafeWrite],
  );

  // --- Settings & Catalog Management ---

  const addStation = useCallback(
    (station: Omit<Station, 'id'>) => {
      if (!uid) return;
      const stationId = makeSafeId(station.type === 'ps5' ? 'ps5' : 'snk');
      const order = Math.min(500, stationsRef.current.length);
      const path = `users/${uid}/stations/${stationId}`;

      const payload: Record<string, unknown> = {
        id: stationId,
        userId: uid,
        name: truncateString(station.name, 60) || 'Station',
        type: station.type,
        billingUnit: station.billingUnit,
        rate: Math.max(0.5, Math.min(50000, station.rate)),
        order,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      };
      if (station.subtitle) payload.subtitle = truncateString(station.subtitle, 80);
      if (station.type === 'ps5') {
        const tiers = getPs5TierRates({ ...station, id: stationId });
        payload.rate = tiers['1p'];
        payload.ps5Rates = tiers;
      }

      runSafeWrite(OperationType.CREATE, path, async () => {
        await setDoc(doc(db, 'users', uid, 'stations', stationId), payload);
      });
    },
    [uid, runSafeWrite],
  );

  const updateStation = useCallback(
    (stationId: string, patch: Partial<Omit<Station, 'id'>>) => {
      if (!uid) return;
      const existing = stationsRef.current.find((s) => s.id === stationId);
      if (!existing) return;

      const merged: Station = { ...existing, ...patch };
      const updatePayload: Record<string, unknown> = {
        name: truncateString(merged.name, 60) || existing.name,
        type: merged.type,
        billingUnit: merged.billingUnit,
        rate: Math.max(0.5, Math.min(50000, merged.rate)),
        updatedAt: serverTimestamp(),
      };
      if (merged.subtitle !== undefined) {
        updatePayload.subtitle = truncateString(merged.subtitle, 80);
      }
      if (merged.type === 'ps5') {
        const tiers = getPs5TierRates(merged);
        updatePayload.rate = tiers['1p'];
        updatePayload.ps5Rates = tiers;
      }

      const path = `users/${uid}/stations/${stationId}`;
      runSafeWrite(OperationType.UPDATE, path, async () => {
        await updateDoc(doc(db, 'users', uid, 'stations', stationId), updatePayload);
      });
    },
    [uid, runSafeWrite],
  );

  const removeStation = useCallback(
    (stationId: string): boolean => {
      if (!uid || activeSessionsRef.current[stationId]) return false;
      const path = `users/${uid}/stations/${stationId}`;
      runSafeWrite(OperationType.DELETE, path, async () => {
        await deleteDoc(doc(db, 'users', uid, 'stations', stationId));
      });
      return true;
    },
    [uid, runSafeWrite],
  );

  const addCanteenMenuItem = useCallback(
    (item: Omit<CanteenItem, 'id'>) => {
      if (!uid) return;
      const itemId = makeSafeId('item');
      const order = Math.min(500, canteenMenuRef.current.length);
      const path = `users/${uid}/canteen_items/${itemId}`;
      runSafeWrite(OperationType.CREATE, path, async () => {
        await setDoc(doc(db, 'users', uid, 'canteen_items', itemId), {
          id: itemId,
          userId: uid,
          name: truncateString(item.name, 60) || 'Item',
          price: Math.max(0, Math.min(50000, item.price)),
          category: item.category,
          order,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      });
    },
    [uid, runSafeWrite],
  );

  const updateCanteenMenuItem = useCallback(
    (itemId: string, patch: Partial<Omit<CanteenItem, 'id'>>) => {
      if (!uid) return;
      const existing = canteenMenuRef.current.find((i) => i.id === itemId);
      if (!existing) return;

      const merged = { ...existing, ...patch };
      const path = `users/${uid}/canteen_items/${itemId}`;
      runSafeWrite(OperationType.UPDATE, path, async () => {
        await updateDoc(doc(db, 'users', uid, 'canteen_items', itemId), {
          name: truncateString(merged.name, 60) || existing.name,
          price: Math.max(0, Math.min(50000, merged.price)),
          category: merged.category,
          updatedAt: serverTimestamp(),
        });
      });
    },
    [uid, runSafeWrite],
  );

  const removeCanteenMenuItem = useCallback(
    (itemId: string) => {
      if (!uid) return;
      const path = `users/${uid}/canteen_items/${itemId}`;
      runSafeWrite(OperationType.DELETE, path, async () => {
        await deleteDoc(doc(db, 'users', uid, 'canteen_items', itemId));
      });
    },
    [uid, runSafeWrite],
  );

  const updateSettings = useCallback(
    (patch: Partial<ClubSettings>) => {
      if (!uid) return;
      const merged = { ...settingsRef.current, ...patch };
      const path = `users/${uid}`;
      runSafeWrite(OperationType.UPDATE, path, async () => {
        await updateDoc(doc(db, 'users', uid), {
          clubName: truncateString(merged.clubName, 80) || DEFAULT_SETTINGS.clubName,
          clubSubtitle: truncateString(merged.clubSubtitle, 120),
          receiptFooter: truncateString(merged.receiptFooter, 200),
          roundingIncrement: merged.roundingIncrement,
          updatedAt: serverTimestamp(),
        });
      });
    },
    [uid, runSafeWrite],
  );

  const clearTransactions = useCallback(() => {
    if (!uid) return;
    const path = `users/${uid}/transactions`;
    runSafeWrite(OperationType.DELETE, path, async () => {
      const snap = await getDocs(
        query(collection(db, 'users', uid, 'transactions'), where('userId', '==', uid)),
      );
      await deleteRefsInChunks(snap.docs.map((d) => d.ref));
    });
  }, [uid, runSafeWrite]);

  const resetAllData = useCallback(() => {
    if (!uid) return;
    const path = `users/${uid}`;
    runSafeWrite(OperationType.WRITE, path, async () => {
      const [stSnap, itemSnap, sessSnap, txSnap] = await Promise.all([
        getDocs(query(collection(db, 'users', uid, 'stations'), where('userId', '==', uid))),
        getDocs(query(collection(db, 'users', uid, 'canteen_items'), where('userId', '==', uid))),
        getDocs(
          query(collection(db, 'users', uid, 'active_sessions'), where('userId', '==', uid)),
        ),
        getDocs(query(collection(db, 'users', uid, 'transactions'), where('userId', '==', uid))),
      ]);

      // Delete existing documents in chunks of <= 12 first so we never exceed
      // Firestore's 20 rule-evaluation exists() calls per batch or collide on same doc ref.
      const allDeleteRefs = [
        ...sessSnap.docs.map((d) => d.ref),
        ...stSnap.docs.map((d) => d.ref),
        ...itemSnap.docs.map((d) => d.ref),
        ...txSnap.docs.map((d) => d.ref),
      ];
      await deleteRefsInChunks(allDeleteRefs);

      // Re-seed default stations (5 docs = 5 exists() calls)
      const stationsBatch = writeBatch(db);
      DEFAULT_STATIONS.forEach((st, idx) => {
        const payload: Record<string, unknown> = {
          id: st.id,
          userId: uid,
          name: truncateString(st.name, 60),
          type: st.type,
          billingUnit: st.billingUnit,
          rate: st.rate,
          order: idx,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        };
        if (st.subtitle) payload.subtitle = truncateString(st.subtitle, 80);
        if (st.type === 'ps5' && st.ps5Rates) payload.ps5Rates = st.ps5Rates;
        stationsBatch.set(doc(db, 'users', uid, 'stations', st.id), payload);
      });
      await stationsBatch.commit();

      // Re-seed default canteen menu (6 docs = 6 exists() calls)
      const canteenBatch = writeBatch(db);
      DEFAULT_CANTEEN_MENU.forEach((item, idx) => {
        canteenBatch.set(doc(db, 'users', uid, 'canteen_items', item.id), {
          id: item.id,
          userId: uid,
          name: truncateString(item.name, 60),
          price: item.price,
          category: item.category,
          order: idx,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      });
      await canteenBatch.commit();

      // Reset club profile settings
      await updateDoc(doc(db, 'users', uid), {
        clubName: DEFAULT_SETTINGS.clubName,
        clubSubtitle: DEFAULT_SETTINGS.clubSubtitle,
        receiptFooter: DEFAULT_SETTINGS.receiptFooter,
        roundingIncrement: DEFAULT_SETTINGS.roundingIncrement,
        nextReceiptSeq: DEFAULT_SETTINGS.nextReceiptSeq,
        onboardingComplete: true,
        updatedAt: serverTimestamp(),
      });
    });
  }, [uid, runSafeWrite]);

  const syncFromAtlas = useCallback(async () => {
    setDbStatus((prev) => ({ ...prev, lastSyncedAt: Date.now() }));
    return { ok: true, message: 'Live multi-device sync is active.' };
  }, []);

  return {
    stations,
    canteenMenu,
    activeSessions,
    transactions,
    settings,
    loadingWorkspace,
    dbStatus,
    syncFromAtlas,
    now,
    startSession,
    pauseSession,
    resumeSession,
    togglePs5Mode,
    extendPrepaidTime,
    transferSession,
    addCanteenItem,
    updateCanteenQty,
    updateSessionCustomer,
    completeCheckout,
    addStation,
    updateStation,
    removeStation,
    addCanteenMenuItem,
    updateCanteenMenuItem,
    removeCanteenMenuItem,
    updateSettings,
    clearTransactions,
    resetAllData,
  };
}
