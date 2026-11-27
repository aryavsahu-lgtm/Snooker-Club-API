import { useCallback, useEffect, useRef, useState } from 'react';
import {
  DEFAULT_CANTEEN_MENU,
  DEFAULT_SETTINGS,
  DEFAULT_STATIONS,
} from '../data/defaults';
import {
  ActiveSession,
  CanteenItem,
  ClubSettings,
  CompletedTransaction,
  PaymentMethod,
  Ps5Mode,
  Station,
} from '../types/pos';
import {
  computeSessionMetrics,
  getPs5TierRates,
  getSegmentLabel,
  getStationBillingUnit,
  getStationRate,
  normalizePs5Mode,
} from '../utils/billing';

const STORAGE_KEY = 'cue_console_pos_state_v4';
const LEGACY_STORAGE_KEY = 'cue_console_pos_state_v3';

export interface PersistedPosState {
  stations: Station[];
  canteenMenu: CanteenItem[];
  activeSessions: Record<string, ActiveSession>;
  transactions: CompletedTransaction[];
  settings: ClubSettings;
}

export interface AtlasSyncStatus {
  configured: boolean;
  connected: boolean;
  dbName: string;
  syncing: boolean;
  lastSyncedAt: number | null;
  message: string | null;
}

function makeId(prefix: string): string {
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
}

function normalizeState(raw: Partial<PersistedPosState>): PersistedPosState {
  const stations: Station[] = (Array.isArray(raw.stations) ? raw.stations : DEFAULT_STATIONS).map(
    (station) => {
      const billingUnit = getStationBillingUnit(station);
      if (station.type === 'ps5') {
        const ps5Rates = getPs5TierRates(station);
        return {
          ...station,
          billingUnit,
          rate: ps5Rates['1p'],
          ps5Rates,
        };
      }
      return {
        ...station,
        billingUnit,
      };
    },
  );

  const rawSessions = raw.activeSessions ?? {};
  const activeSessions: Record<string, ActiveSession> = {};
  for (const [stationId, session] of Object.entries(rawSessions)) {
    if (!session) continue;
    activeSessions[stationId] = {
      ...session,
      ps5Mode: normalizePs5Mode(session.ps5Mode),
      segments: Array.isArray(session.segments)
        ? session.segments.map((seg) => ({
            ...seg,
            billingUnit: seg.billingUnit ?? 'hour',
            ps5Mode: seg.ps5Mode ? normalizePs5Mode(seg.ps5Mode) : undefined,
          }))
        : [],
    };
  }

  return {
    stations,
    canteenMenu: Array.isArray(raw.canteenMenu) ? raw.canteenMenu : DEFAULT_CANTEEN_MENU,
    activeSessions,
    transactions: Array.isArray(raw.transactions) ? raw.transactions : [],
    settings: { ...DEFAULT_SETTINGS, ...(raw.settings ?? {}) },
  };
}

function loadInitialState(): PersistedPosState {
  try {
    const raw =
      window.localStorage.getItem(STORAGE_KEY) ??
      window.localStorage.getItem(LEGACY_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<PersistedPosState>;
      if (Array.isArray(parsed.stations) && Array.isArray(parsed.canteenMenu)) {
        return normalizeState(parsed);
      }
    }
  } catch {
    // Fallback to defaults if localStorage is unavailable or corrupted
  }

  return {
    stations: DEFAULT_STATIONS,
    canteenMenu: DEFAULT_CANTEEN_MENU,
    activeSessions: {},
    transactions: [],
    settings: DEFAULT_SETTINGS,
  };
}

export interface CheckoutPayload {
  stationId: string;
  frozenAt: number;
  discountType: 'flat' | 'percent';
  discountValue: number;
  paymentMethod: PaymentMethod;
  customerName: string;
}

export function usePosStore(authToken: string | null, onUnauthorized?: () => void) {
  const [state, setState] = useState<PersistedPosState>(() => loadInitialState());
  const [now, setNow] = useState<number>(() => Date.now());
  const [dbStatus, setDbStatus] = useState<AtlasSyncStatus>({
    configured: false,
    connected: false,
    dbName: 'cue_console_pos',
    syncing: false,
    lastSyncedAt: null,
    message: null,
  });

  const stateRef = useRef<PersistedPosState>(state);
  stateRef.current = state;

  const authTokenRef = useRef<string | null>(authToken);
  authTokenRef.current = authToken;

  const onUnauthorizedRef = useRef(onUnauthorized);
  onUnauthorizedRef.current = onUnauthorized;

  const atlasReadyRef = useRef<boolean>(false);
  const skipNextRemoteSyncRef = useRef<boolean>(false);
  const syncTimerRef = useRef<number | null>(null);

  const syncFromAtlas = useCallback(async (): Promise<{
    connected: boolean;
    configured: boolean;
    message: string;
  }> => {
    const token = authTokenRef.current;
    if (!token) {
      atlasReadyRef.current = false;
      return { connected: false, configured: false, message: 'Sign in to sync with MongoDB Atlas.' };
    }

    setDbStatus((prev) => ({ ...prev, syncing: true }));
    try {
      const res = await fetch('/api/pos/state', {
        method: 'GET',
        headers: {
          Accept: 'application/json',
          Authorization: `Bearer ${token}`,
        },
      });

      if (res.status === 401) {
        atlasReadyRef.current = false;
        setDbStatus((prev) => ({ ...prev, syncing: false, connected: false }));
        onUnauthorizedRef.current?.();
        return { connected: false, configured: false, message: 'Session expired. Please sign in again.' };
      }

      const data = (await res.json()) as {
        configured?: boolean;
        connected?: boolean;
        dbName?: string;
        state?: Partial<PersistedPosState> | null;
        message?: string;
        error?: string;
      };

      const configured = Boolean(data.configured);
      const connected = Boolean(data.connected);
      const dbName = data.dbName ?? 'cue_console_pos';

      if (connected && data.state) {
        skipNextRemoteSyncRef.current = true;
        atlasReadyRef.current = true;
        const normalized = normalizeState(data.state);
        setState(normalized);
        const syncedAt = Date.now();
        const msg = `Synced with MongoDB Atlas (${dbName})`;
        setDbStatus({
          configured: true,
          connected: true,
          dbName,
          syncing: false,
          lastSyncedAt: syncedAt,
          message: msg,
        });
        return { connected: true, configured: true, message: msg };
      }

      atlasReadyRef.current = false;
      const msg =
        data.error ??
        data.message ??
        (configured
          ? 'Unable to reach MongoDB Atlas right now.'
          : 'Add MONGODB_URI in Settings -> Secrets to enable cloud sync.');
      setDbStatus({
        configured,
        connected: false,
        dbName,
        syncing: false,
        lastSyncedAt: null,
        message: msg,
      });
      return { connected: false, configured, message: msg };
    } catch {
      atlasReadyRef.current = false;
      const msg = 'Server unavailable; saving changes locally.';
      setDbStatus((prev) => ({
        ...prev,
        connected: false,
        syncing: false,
        message: msg,
      }));
      return { connected: false, configured: false, message: msg };
    }
  }, []);

  // Hydrate live state from MongoDB Atlas once signed in
  useEffect(() => {
    if (!authToken) {
      atlasReadyRef.current = false;
      return;
    }
    void syncFromAtlas();
  }, [authToken, syncFromAtlas]);

  // Persist every state change immediately to localStorage + debounced sync to MongoDB Atlas
  useEffect(() => {
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch {
      // Ignore storage quota errors
    }

    if (skipNextRemoteSyncRef.current) {
      skipNextRemoteSyncRef.current = false;
      return;
    }

    if (!atlasReadyRef.current || !authTokenRef.current) {
      return;
    }

    if (syncTimerRef.current !== null) {
      window.clearTimeout(syncTimerRef.current);
    }

    syncTimerRef.current = window.setTimeout(() => {
      const token = authTokenRef.current;
      if (!token) return;
      setDbStatus((prev) => ({ ...prev, syncing: true }));
      void fetch('/api/pos/state', {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify(stateRef.current),
      })
        .then(async (res) => {
          if (res.status === 401) {
            atlasReadyRef.current = false;
            setDbStatus((prev) => ({ ...prev, syncing: false, connected: false }));
            onUnauthorizedRef.current?.();
            return;
          }
          const data = (await res.json()) as {
            ok?: boolean;
            dbName?: string;
            syncedAt?: number;
            error?: string;
          };
          if (res.ok && data.ok) {
            setDbStatus((prev) => ({
              ...prev,
              configured: true,
              connected: true,
              dbName: data.dbName ?? prev.dbName,
              syncing: false,
              lastSyncedAt: data.syncedAt ?? Date.now(),
              message: `Synced with MongoDB Atlas (${data.dbName ?? prev.dbName})`,
            }));
          } else {
            setDbStatus((prev) => ({
              ...prev,
              connected: false,
              syncing: false,
              message: data.error ?? 'Failed to sync changes to MongoDB Atlas.',
            }));
          }
        })
        .catch(() => {
          setDbStatus((prev) => ({
            ...prev,
            connected: false,
            syncing: false,
            message: 'Network error while syncing to MongoDB Atlas.',
          }));
        });
    }, 350);

    return () => {
      if (syncTimerRef.current !== null) {
        window.clearTimeout(syncTimerRef.current);
      }
    };
  }, [state]);

  // 1-second real-timestamp heartbeat (immune to tab sleep drift)
  useEffect(() => {
    const interval = window.setInterval(() => {
      setNow(Date.now());
    }, 1000);
    return () => window.clearInterval(interval);
  }, []);

  const startSession = useCallback(
    (
      stationId: string,
      options?: { durationLimitMinutes?: number | null; ps5Mode?: Ps5Mode; customerName?: string },
    ) => {
      const timestamp = Date.now();
      setNow(timestamp);
      setState((prev) => {
        if (prev.activeSessions[stationId]) return prev;
        const station = prev.stations.find((s) => s.id === stationId);
        if (!station) return prev;

        const ps5Mode: Ps5Mode = normalizePs5Mode(options?.ps5Mode ?? '1p');
        const rate = getStationRate(station, ps5Mode);
        const billingUnit = getStationBillingUnit(station);
        const label = getSegmentLabel(station, ps5Mode);

        const newSession: ActiveSession = {
          id: makeId('sess'),
          stationId,
          startedAt: timestamp,
          status: 'running',
          pausedAt: null,
          totalPausedMs: 0,
          durationLimitMinutes: options?.durationLimitMinutes ?? null,
          ps5Mode,
          segments: [
            {
              id: makeId('seg'),
              stationId: station.id,
              stationName: station.name,
              startedAt: timestamp,
              endedAt: null,
              rate,
              billingUnit,
              label,
              ps5Mode: station.type === 'ps5' ? ps5Mode : undefined,
            },
          ],
          canteenOrders: [],
          customerName: options?.customerName?.trim() ?? '',
        };

        return {
          ...prev,
          activeSessions: {
            ...prev.activeSessions,
            [stationId]: newSession,
          },
        };
      });
    },
    [],
  );

  const pauseSession = useCallback((stationId: string) => {
    const timestamp = Date.now();
    setNow(timestamp);
    setState((prev) => {
      const session = prev.activeSessions[stationId];
      if (!session || session.status === 'paused') return prev;

      const updatedSegments = session.segments.map((seg, idx) =>
        idx === session.segments.length - 1 && seg.endedAt === null
          ? { ...seg, endedAt: timestamp }
          : seg,
      );

      return {
        ...prev,
        activeSessions: {
          ...prev.activeSessions,
          [stationId]: {
            ...session,
            status: 'paused',
            pausedAt: timestamp,
            segments: updatedSegments,
          },
        },
      };
    });
  }, []);

  const resumeSession = useCallback((stationId: string) => {
    const timestamp = Date.now();
    setNow(timestamp);
    setState((prev) => {
      const session = prev.activeSessions[stationId];
      const station = prev.stations.find((s) => s.id === stationId);
      if (!session || !station || session.status !== 'paused') return prev;

      const pauseDelta = session.pausedAt ? Math.max(0, timestamp - session.pausedAt) : 0;
      const mode = normalizePs5Mode(session.ps5Mode);
      const rate = getStationRate(station, mode);
      const billingUnit = getStationBillingUnit(station);
      const label = getSegmentLabel(station, mode);

      return {
        ...prev,
        activeSessions: {
          ...prev.activeSessions,
          [stationId]: {
            ...session,
            ps5Mode: mode,
            status: 'running',
            pausedAt: null,
            totalPausedMs: session.totalPausedMs + pauseDelta,
            segments: [
              ...session.segments,
              {
                id: makeId('seg'),
                stationId: station.id,
                stationName: station.name,
                startedAt: timestamp,
                endedAt: null,
                rate,
                billingUnit,
                label,
                ps5Mode: station.type === 'ps5' ? mode : undefined,
              },
            ],
          },
        },
      };
    });
  }, []);

  const togglePs5Mode = useCallback((stationId: string, nextMode: Ps5Mode) => {
    const timestamp = Date.now();
    setNow(timestamp);
    setState((prev) => {
      const session = prev.activeSessions[stationId];
      const station = prev.stations.find((s) => s.id === stationId);
      if (!session || !station || station.type !== 'ps5' || session.ps5Mode === nextMode) {
        return prev;
      }

      if (session.status === 'paused') {
        return {
          ...prev,
          activeSessions: {
            ...prev.activeSessions,
            [stationId]: {
              ...session,
              ps5Mode: nextMode,
            },
          },
        };
      }

      const closedSegments = session.segments.map((seg, idx) =>
        idx === session.segments.length - 1 && seg.endedAt === null
          ? { ...seg, endedAt: timestamp }
          : seg,
      );

      const nextRate = getStationRate(station, nextMode);
      const billingUnit = getStationBillingUnit(station);
      const nextLabel = getSegmentLabel(station, nextMode);

      return {
        ...prev,
        activeSessions: {
          ...prev.activeSessions,
          [stationId]: {
            ...session,
            ps5Mode: nextMode,
            segments: [
              ...closedSegments,
              {
                id: makeId('seg'),
                stationId: station.id,
                stationName: station.name,
                startedAt: timestamp,
                endedAt: null,
                rate: nextRate,
                billingUnit,
                label: nextLabel,
                ps5Mode: nextMode,
              },
            ],
          },
        },
      };
    });
  }, []);

  const extendPrepaidTime = useCallback((stationId: string, addMinutes: number | null) => {
    setState((prev) => {
      const session = prev.activeSessions[stationId];
      if (!session) return prev;
      const nextLimit =
        addMinutes === null
          ? null
          : (session.durationLimitMinutes ?? 0) + addMinutes;

      return {
        ...prev,
        activeSessions: {
          ...prev.activeSessions,
          [stationId]: {
            ...session,
            durationLimitMinutes: nextLimit,
          },
        },
      };
    });
  }, []);

  const transferSession = useCallback((fromStationId: string, toStationId: string): boolean => {
    if (fromStationId === toStationId) return false;
    const current = stateRef.current;
    const session = current.activeSessions[fromStationId];
    const destStation = current.stations.find((s) => s.id === toStationId);
    if (!session || !destStation || current.activeSessions[toStationId]) {
      return false;
    }

    const timestamp = Date.now();
    setNow(timestamp);

    setState((prev) => {
      const activeSess = prev.activeSessions[fromStationId];
      const target = prev.stations.find((s) => s.id === toStationId);
      if (!activeSess || !target || prev.activeSessions[toStationId]) {
        return prev;
      }

      const mode = normalizePs5Mode(activeSess.ps5Mode);
      const nextRate = getStationRate(target, mode);
      const nextUnit = getStationBillingUnit(target);
      const nextLabel = getSegmentLabel(target, mode);

      let nextSegments = activeSess.segments;
      if (activeSess.status === 'running') {
        const closed = activeSess.segments.map((seg, idx) =>
          idx === activeSess.segments.length - 1 && seg.endedAt === null
            ? { ...seg, endedAt: timestamp }
            : seg,
        );
        nextSegments = [
          ...closed,
          {
            id: makeId('seg'),
            stationId: target.id,
            stationName: target.name,
            startedAt: timestamp,
            endedAt: null,
            rate: nextRate,
            billingUnit: nextUnit,
            label: nextLabel,
            ps5Mode: target.type === 'ps5' ? mode : undefined,
          },
        ];
      }

      const nextActive = { ...prev.activeSessions };
      delete nextActive[fromStationId];
      nextActive[toStationId] = {
        ...activeSess,
        ps5Mode: mode,
        stationId: toStationId,
        segments: nextSegments,
      };

      return {
        ...prev,
        activeSessions: nextActive,
      };
    });

    return true;
  }, []);

  const addCanteenItem = useCallback((stationId: string, item: CanteenItem) => {
    setState((prev) => {
      const session = prev.activeSessions[stationId];
      if (!session) return prev;

      const existingIdx = session.canteenOrders.findIndex((o) => o.itemId === item.id);
      const nextOrders =
        existingIdx >= 0
          ? session.canteenOrders.map((o, idx) =>
              idx === existingIdx ? { ...o, quantity: o.quantity + 1 } : o,
            )
          : [
              ...session.canteenOrders,
              {
                itemId: item.id,
                name: item.name,
                unitPrice: item.price,
                quantity: 1,
              },
            ];

      return {
        ...prev,
        activeSessions: {
          ...prev.activeSessions,
          [stationId]: {
            ...session,
            canteenOrders: nextOrders,
          },
        },
      };
    });
  }, []);

  const updateCanteenQty = useCallback((stationId: string, itemId: string, delta: number) => {
    setState((prev) => {
      const session = prev.activeSessions[stationId];
      if (!session) return prev;

      const nextOrders = session.canteenOrders
        .map((o) => (o.itemId === itemId ? { ...o, quantity: o.quantity + delta } : o))
        .filter((o) => o.quantity > 0);

      return {
        ...prev,
        activeSessions: {
          ...prev.activeSessions,
          [stationId]: {
            ...session,
            canteenOrders: nextOrders,
          },
        },
      };
    });
  }, []);

  const updateSessionCustomer = useCallback((stationId: string, customerName: string) => {
    setState((prev) => {
      const session = prev.activeSessions[stationId];
      if (!session) return prev;
      return {
        ...prev,
        activeSessions: {
          ...prev.activeSessions,
          [stationId]: {
            ...session,
            customerName,
          },
        },
      };
    });
  }, []);

  const completeCheckout = useCallback((payload: CheckoutPayload): CompletedTransaction | null => {
    const current = stateRef.current;
    const session = current.activeSessions[payload.stationId];
    const station = current.stations.find((s) => s.id === payload.stationId);
    if (!session || !station) return null;

    const metrics = computeSessionMetrics(
      session,
      payload.frozenAt,
      current.settings.roundingIncrement,
    );

    const subtotal = metrics.timeCharge + metrics.canteenCharge;
    let discountAmount = 0;
    if (payload.discountType === 'percent') {
      const clampedPct = Math.min(100, Math.max(0, payload.discountValue));
      discountAmount = Math.round((subtotal * clampedPct) / 100);
    } else {
      discountAmount = Math.min(subtotal, Math.max(0, Math.round(payload.discountValue)));
    }

    const totalAmount = Math.max(0, subtotal - discountAmount);
    const seq = current.settings.nextReceiptSeq;
    const nextReceiptSeq = seq + 1;
    const receiptNumber = `CC-${seq}`;

    const tx: CompletedTransaction = {
      id: makeId('tx'),
      receiptNumber,
      stationId: station.id,
      stationName: station.name,
      stationType: station.type,
      startedAt: session.startedAt,
      endedAt: payload.frozenAt,
      activeDurationMs: metrics.activeDurationMs,
      pausedDurationMs: metrics.pausedDurationMs,
      durationLimitMinutes: session.durationLimitMinutes,
      wasOvertime: metrics.isOvertime,
      segmentBreakdown: metrics.segmentBreakdown,
      timeCharge: metrics.timeCharge,
      canteenOrders: session.canteenOrders,
      canteenCharge: metrics.canteenCharge,
      subtotal,
      discountType: payload.discountType,
      discountValue: payload.discountValue,
      discountAmount,
      totalAmount,
      paymentMethod: payload.paymentMethod,
      customerName: payload.customerName.trim(),
      completedAt: Date.now(),
    };

    setState((prev) => {
      if (!prev.activeSessions[payload.stationId]) return prev;
      const nextActive = { ...prev.activeSessions };
      delete nextActive[payload.stationId];

      return {
        ...prev,
        activeSessions: nextActive,
        transactions: [tx, ...prev.transactions],
        settings: {
          ...prev.settings,
          nextReceiptSeq: prev.settings.nextReceiptSeq + 1,
        },
      };
    });

    // Immediately record settled transaction in MongoDB Atlas when connected
    if (atlasReadyRef.current && authTokenRef.current) {
      void fetch('/api/pos/transactions', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${authTokenRef.current}`,
        },
        body: JSON.stringify({ transaction: tx, nextReceiptSeq }),
      }).catch(() => {
        // Fallback debounced state sync will retry automatically
      });
    }

    return tx;
  }, []);

  // Station CRUD
  const addStation = useCallback((station: Omit<Station, 'id'>) => {
    setState((prev) => ({
      ...prev,
      stations: [
        ...prev.stations,
        {
          ...station,
          id: makeId(station.type === 'snooker' ? 'snk' : 'ps5'),
        },
      ],
    }));
  }, []);

  const updateStation = useCallback((stationId: string, patch: Partial<Omit<Station, 'id'>>) => {
    setState((prev) => ({
      ...prev,
      stations: prev.stations.map((s) => (s.id === stationId ? { ...s, ...patch } : s)),
    }));
  }, []);

  const removeStation = useCallback((stationId: string): boolean => {
    if (stateRef.current.activeSessions[stationId]) return false;
    setState((prev) => {
      if (prev.activeSessions[stationId]) return prev;
      return {
        ...prev,
        stations: prev.stations.filter((s) => s.id !== stationId),
      };
    });
    return true;
  }, []);

  // Canteen Menu CRUD
  const addCanteenMenuItem = useCallback((item: Omit<CanteenItem, 'id'>) => {
    setState((prev) => ({
      ...prev,
      canteenMenu: [
        ...prev.canteenMenu,
        {
          ...item,
          id: makeId('item'),
        },
      ],
    }));
  }, []);

  const updateCanteenMenuItem = useCallback(
    (itemId: string, patch: Partial<Omit<CanteenItem, 'id'>>) => {
      setState((prev) => ({
        ...prev,
        canteenMenu: prev.canteenMenu.map((item) =>
          item.id === itemId ? { ...item, ...patch } : item,
        ),
      }));
    },
    [],
  );

  const removeCanteenMenuItem = useCallback((itemId: string) => {
    setState((prev) => ({
      ...prev,
      canteenMenu: prev.canteenMenu.filter((item) => item.id !== itemId),
    }));
  }, []);

  // Settings & Data Management
  const updateSettings = useCallback((patch: Partial<ClubSettings>) => {
    setState((prev) => ({
      ...prev,
      settings: { ...prev.settings, ...patch },
    }));
  }, []);

  const clearTransactions = useCallback(() => {
    setState((prev) => ({
      ...prev,
      transactions: [],
    }));
  }, []);

  const resetAllData = useCallback(() => {
    const timestamp = Date.now();
    setNow(timestamp);
    setState({
      stations: DEFAULT_STATIONS,
      canteenMenu: DEFAULT_CANTEEN_MENU,
      activeSessions: {},
      transactions: [],
      settings: DEFAULT_SETTINGS,
    });
  }, []);

  return {
    now,
    dbStatus,
    syncFromAtlas,
    stations: state.stations,
    canteenMenu: state.canteenMenu,
    activeSessions: state.activeSessions,
    transactions: state.transactions,
    settings: state.settings,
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
