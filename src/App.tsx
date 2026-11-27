/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  onAuthStateChanged,
  sendEmailVerification,
  signOut,
  type User,
} from 'firebase/auth';
import { CheckCircle2, LogOut, MailCheck, RefreshCw, X } from 'lucide-react';
import { CanteenDrawer } from './components/CanteenDrawer';
import { CheckoutModal } from './components/CheckoutModal';
import { CreateAccountPage } from './components/CreateAccountPage';
import { DailyLedgerView } from './components/DailyLedgerView';
import { FloorSummaryBar } from './components/FloorSummaryBar';
import { LoginPage } from './components/LoginPage';
import { OfflineIndicator } from './components/OfflineIndicator';
import { SettingsDrawer } from './components/SettingsDrawer';
import { StationCard } from './components/StationCard';
import { TopBar } from './components/TopBar';
import { TransferDrawer } from './components/TransferDrawer';
import { DEFAULT_SETTINGS } from './data/defaults';
import { usePosStore } from './hooks/usePosStore';
import { auth } from './lib/firebase';
import { ActiveNavView, CompletedTransaction, FloorFilter, Station } from './types/pos';
import { computeSessionMetrics, formatINR, getLocalDateKey } from './utils/billing';

interface PendingCheckout {
  stationId: string;
  frozenAt: number;
}

interface ToastMessage {
  id: number;
  text: string;
  receiptTx?: CompletedTransaction;
}

export default function App() {
  const [authReady, setAuthReady] = useState(false);
  const [firebaseUser, setFirebaseUser] = useState<User | null>(null);
  const [authRefreshTick, setAuthRefreshTick] = useState(0);
  const [authPage, setAuthPage] = useState<'login' | 'register'>('login');
  const [pendingClubName, setPendingClubName] = useState<string>('');
  const [verifyFeedback, setVerifyFeedback] = useState<string | null>(null);
  const [verifyBusy, setVerifyBusy] = useState(false);

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, (user) => {
      setFirebaseUser(user);
      setAuthReady(true);
    });
    return unsubscribe;
  }, []);

  const verifiedUser = useMemo(() => {
    // Depend on authRefreshTick so reload() immediately updates verification status
    void authRefreshTick;
    if (!firebaseUser) return null;
    return firebaseUser.emailVerified ? firebaseUser : null;
  }, [firebaseUser, authRefreshTick]);

  const store = usePosStore(verifiedUser, pendingClubName || undefined);
  const [activeView, setActiveView] = useState<ActiveNavView>('floor');
  const [floorFilter, setFloorFilter] = useState<FloorFilter>('all');
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [canteenDrawerStationId, setCanteenDrawerStationId] = useState<string | null>(null);
  const [transferDrawerStationId, setTransferDrawerStationId] = useState<string | null>(null);
  const [pendingCheckout, setPendingCheckout] = useState<PendingCheckout | null>(null);
  const [reprintTx, setReprintTx] = useState<CompletedTransaction | null>(null);
  const [toast, setToast] = useState<ToastMessage | null>(null);

  const handleLogout = useCallback(() => {
    setAuthPage('login');
    setPendingClubName('');
    setVerifyFeedback(null);
    setSettingsOpen(false);
    setCanteenDrawerStationId(null);
    setTransferDrawerStationId(null);
    setPendingCheckout(null);
    setReprintTx(null);
    setToast(null);
    void signOut(auth).catch(() => {
      // Auth listener clears user state
    });
  }, []);

  const handleCheckVerification = async () => {
    if (!firebaseUser) return;
    setVerifyBusy(true);
    setVerifyFeedback(null);
    try {
      await firebaseUser.reload();
      if (auth.currentUser?.emailVerified) {
        setFirebaseUser(auth.currentUser);
        setAuthRefreshTick((t) => t + 1);
      } else {
        setVerifyFeedback('Email is not verified yet. Open the verification link in your inbox, then tap again.');
      }
    } catch {
      setVerifyFeedback('Could not check verification status. Please try again.');
    } finally {
      setVerifyBusy(false);
    }
  };

  const handleResendVerification = async () => {
    if (!firebaseUser) return;
    setVerifyBusy(true);
    setVerifyFeedback(null);
    try {
      await sendEmailVerification(firebaseUser);
      setVerifyFeedback('Verification email sent. Check your inbox and spam folder.');
    } catch {
      setVerifyFeedback('Please wait a moment before requesting another verification email.');
    } finally {
      setVerifyBusy(false);
    }
  };

  const showToast = (text: string, receiptTx?: CompletedTransaction) => {
    setToast({ id: Date.now(), text, receiptTx });
  };

  useEffect(() => {
    if (!toast) return;
    const timer = window.setTimeout(() => setToast(null), 5000);
    return () => window.clearTimeout(timer);
  }, [toast]);

  // Derived Floor Metrics
  const floorStats = useMemo(() => {
    const snookerStations = store.stations.filter((s) => s.type === 'snooker');
    const ps5Stations = store.stations.filter((s) => s.type === 'ps5');

    let activeCount = 0;
    let snookerActive = 0;
    let ps5Active = 0;
    let overtimeCount = 0;
    let liveRunningRevenue = 0;

    for (const station of store.stations) {
      const session = store.activeSessions[station.id];
      if (!session) continue;
      activeCount += 1;
      if (station.type === 'snooker') snookerActive += 1;
      if (station.type === 'ps5') ps5Active += 1;

      const metrics = computeSessionMetrics(
        session,
        store.now,
        store.settings.roundingIncrement,
      );
      liveRunningRevenue += metrics.totalCharge;
      if (metrics.isOvertime) overtimeCount += 1;
    }

    const todayKey = getLocalDateKey(store.now);
    let todayCollectedRevenue = 0;
    let todaySessionsCount = 0;
    for (const tx of store.transactions) {
      if (getLocalDateKey(tx.completedAt) === todayKey) {
        todayCollectedRevenue += tx.totalAmount;
        todaySessionsCount += 1;
      }
    }

    return {
      totalStations: store.stations.length,
      snookerTotal: snookerStations.length,
      ps5Total: ps5Stations.length,
      activeCount,
      snookerActive,
      ps5Active,
      overtimeCount,
      liveRunningRevenue,
      todayCollectedRevenue,
      todaySessionsCount,
    };
  }, [
    store.stations,
    store.activeSessions,
    store.now,
    store.settings.roundingIncrement,
    store.transactions,
  ]);

  const availableStations = useMemo(
    () => store.stations.filter((s) => !store.activeSessions[s.id]),
    [store.stations, store.activeSessions],
  );

  const filteredStations = useMemo(() => {
    return store.stations.filter((station) => {
      const isActive = Boolean(store.activeSessions[station.id]);
      if (floorFilter === 'snooker') return station.type === 'snooker';
      if (floorFilter === 'ps5') return station.type === 'ps5';
      if (floorFilter === 'active') return isActive;
      if (floorFilter === 'available') return !isActive;
      return true;
    });
  }, [store.stations, store.activeSessions, floorFilter]);

  const snookerGroup = useMemo(
    () => filteredStations.filter((s) => s.type === 'snooker'),
    [filteredStations],
  );
  const ps5Group = useMemo(
    () => filteredStations.filter((s) => s.type === 'ps5'),
    [filteredStations],
  );

  const handleOpenCheckout = (stationId: string) => {
    if (!store.activeSessions[stationId]) return;
    setCanteenDrawerStationId(null);
    setTransferDrawerStationId(null);
    setPendingCheckout({
      stationId,
      frozenAt: Date.now(),
    });
  };

  const handleTransfer = (fromId: string, toId: string) => {
    const fromName = store.stations.find((s) => s.id === fromId)?.name ?? 'Station';
    const toName = store.stations.find((s) => s.id === toId)?.name ?? 'Station';
    const ok = store.transferSession(fromId, toId);
    setTransferDrawerStationId(null);
    if (ok) {
      showToast(`Transferred ${fromName} to ${toName}`);
    }
  };

  const checkoutStation = pendingCheckout
    ? store.stations.find((s) => s.id === pendingCheckout.stationId)
    : undefined;
  const checkoutSession = pendingCheckout
    ? store.activeSessions[pendingCheckout.stationId]
    : undefined;

  const canteenStation = canteenDrawerStationId
    ? store.stations.find((s) => s.id === canteenDrawerStationId) ?? null
    : null;
  const canteenSession = canteenDrawerStationId
    ? store.activeSessions[canteenDrawerStationId]
    : undefined;

  const transferStation = transferDrawerStationId
    ? store.stations.find((s) => s.id === transferDrawerStationId) ?? null
    : null;
  const transferSession = transferDrawerStationId
    ? store.activeSessions[transferDrawerStationId]
    : undefined;

  const renderStationGrid = (list: Station[], startIndex = 0) => (
    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4 items-start">
      {list.map((station, idx) => (
        <StationCard
          key={`${floorFilter}-${station.id}`}
          cardIndex={startIndex + idx}
          station={station}
          session={store.activeSessions[station.id]}
          now={store.now}
          roundingIncrement={store.settings.roundingIncrement}
          canteenMenu={store.canteenMenu}
          availableStations={availableStations}
          onStart={store.startSession}
          onPause={store.pauseSession}
          onResume={store.resumeSession}
          onTogglePs5Mode={store.togglePs5Mode}
          onExtendPrepaid={store.extendPrepaidTime}
          onOpenTransferDrawer={(id) => {
            setCanteenDrawerStationId(null);
            setTransferDrawerStationId(id);
          }}
          onAddCanteenItem={store.addCanteenItem}
          onUpdateCanteenQty={store.updateCanteenQty}
          onUpdateCustomer={store.updateSessionCustomer}
          onOpenCanteenDrawer={(id) => {
            setTransferDrawerStationId(null);
            setCanteenDrawerStationId(id);
          }}
          onOpenCheckout={handleOpenCheckout}
        />
      ))}
    </div>
  );

  // 1. Initial Auth Session Boot
  if (!authReady) {
    return (
      <div className="min-h-screen bg-[#F9F8F6] text-[#18181B] flex flex-col justify-center items-center px-4">
        <div className="w-full max-w-[360px] bg-[#FFFFFF] border border-[#EAE8E3] rounded-xl shadow-[0_1px_2px_rgba(16,24,40,0.04)] overflow-hidden">
          <div className="h-[3px] w-full flex" aria-hidden="true">
            <div className="w-1/2 bg-[#15803D]" />
            <div className="w-1/2 bg-[#1D4ED8]" />
          </div>
          <div className="p-6 text-center">
            <p className="text-sm font-semibold text-[#18181B]">Loading Cue &amp; Console POS</p>
            <p className="mt-1 text-xs text-[#64748B]">Checking your signed-in workspace...</p>
          </div>
        </div>
      </div>
    );
  }

  // 2. Unauthenticated Auth Screens
  if (!firebaseUser) {
    if (authPage === 'register') {
      return (
        <>
          <CreateAccountPage
            defaultClubName={DEFAULT_SETTINGS.clubName}
            onClubNameChosen={(name) => setPendingClubName(name)}
            onBackToLogin={() => setAuthPage('login')}
          />
          <OfflineIndicator />
        </>
      );
    }

    return (
      <>
        <LoginPage
          clubName={DEFAULT_SETTINGS.clubName}
          clubSubtitle={DEFAULT_SETTINGS.clubSubtitle}
          onGoToCreateAccount={() => setAuthPage('register')}
        />
        <OfflineIndicator />
      </>
    );
  }

  // 3. Email Verification Gate (for Email/Password signups)
  if (!verifiedUser) {
    return (
      <div className="min-h-screen bg-[#F9F8F6] text-[#18181B] flex flex-col justify-center items-center px-4 py-8">
        <div className="w-full max-w-[420px] bg-[#FFFFFF] border border-[#EAE8E3] rounded-xl shadow-[0_1px_2px_rgba(16,24,40,0.04)] overflow-hidden card-cascade-in">
          <div className="h-[3px] w-full bg-[#D97706]" aria-hidden="true" />
          <div className="p-6 sm:p-7">
            <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-[#FEF3C7] text-[#92400E] text-[11px] font-semibold">
              <MailCheck className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Verify Your Email</span>
            </div>

            <h1 className="mt-3 text-xl font-bold tracking-tight text-[#18181B]">
              Confirm your email to unlock your lounge
            </h1>
            <p className="mt-2 text-xs text-[#64748B] leading-relaxed">
              We sent a verification link to{' '}
              <span className="font-semibold text-[#18181B]">
                {firebaseUser.email ?? 'your email address'}
              </span>
              . Click that link to protect your private POS workspace, then continue below.
            </p>

            {verifyFeedback && (
              <div
                role="status"
                className="mt-4 px-3 py-2.5 text-xs font-medium text-[#3F3F46] bg-[#F9F8F6] border border-[#EAE8E3] rounded-lg"
              >
                {verifyFeedback}
              </div>
            )}

            <div className="mt-5 space-y-2.5">
              <button
                type="button"
                disabled={verifyBusy}
                onClick={handleCheckVerification}
                className="w-full h-11 px-4 text-sm font-semibold text-[#FFFFFF] bg-[#18181B] hover:bg-[#27272A] disabled:opacity-55 rounded-lg active:scale-[0.97] transition-all inline-flex items-center justify-center gap-2 whitespace-nowrap"
              >
                <RefreshCw
                  className={`w-4 h-4 shrink-0 ${verifyBusy ? 'animate-spin' : ''}`}
                  aria-hidden="true"
                />
                <span>I&apos;ve Verified — Enter Dashboard</span>
              </button>

              <button
                type="button"
                disabled={verifyBusy}
                onClick={handleResendVerification}
                className="w-full h-10 px-4 text-xs font-semibold text-[#18181B] bg-[#F9F8F6] hover:bg-[#F3F1EC] disabled:opacity-55 border border-[#EAE8E3] rounded-lg active:scale-[0.97] transition-all inline-flex items-center justify-center whitespace-nowrap"
              >
                Resend Verification Email
              </button>

              <button
                type="button"
                onClick={handleLogout}
                className="w-full h-10 px-4 text-xs font-medium text-[#64748B] hover:text-[#18181B] bg-[#FFFFFF] hover:bg-[#F9F8F6] border border-[#EAE8E3] rounded-lg active:scale-[0.97] transition-all inline-flex items-center justify-center gap-1.5 whitespace-nowrap"
              >
                <LogOut className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                <span>Sign Out</span>
              </button>
            </div>
          </div>
        </div>
        <OfflineIndicator />
      </div>
    );
  }

  // 4. First-Time Workspace Provisioning / Loading
  if (store.loadingWorkspace) {
    return (
      <div className="min-h-screen bg-[#F9F8F6] text-[#18181B] flex flex-col justify-center items-center px-4">
        <div className="w-full max-w-[380px] bg-[#FFFFFF] border border-[#EAE8E3] rounded-xl shadow-[0_1px_2px_rgba(16,24,40,0.04)] overflow-hidden">
          <div className="h-[3px] w-full flex" aria-hidden="true">
            <div className="w-1/2 bg-[#15803D]" />
            <div className="w-1/2 bg-[#1D4ED8]" />
          </div>
          <div className="p-6 text-center">
            <p className="text-sm font-semibold text-[#18181B]">Preparing your lounge floor</p>
            <p className="mt-1 text-xs text-[#64748B]">
              Syncing Snooker tables, PS5 stations, and active timers...
            </p>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#F9F8F6] text-[#18181B] flex flex-col overflow-x-hidden">
      <TopBar
        clubName={store.settings.clubName}
        userName={verifiedUser.displayName ?? ''}
        userEmail={verifiedUser.email ?? ''}
        activeView={activeView}
        onChangeView={setActiveView}
        onOpenSettings={() => setSettingsOpen(true)}
        onLogout={handleLogout}
      />

      <main className="no-print flex-1 max-w-[1440px] w-full mx-auto px-3 sm:px-6 py-4 sm:py-6 pb-8 space-y-5 sm:space-y-6">
        {activeView === 'floor' ? (
          <>
            <FloorSummaryBar
              now={store.now}
              totalStations={floorStats.totalStations}
              activeCount={floorStats.activeCount}
              snookerTotal={floorStats.snookerTotal}
              snookerActive={floorStats.snookerActive}
              ps5Total={floorStats.ps5Total}
              ps5Active={floorStats.ps5Active}
              overtimeCount={floorStats.overtimeCount}
              liveRunningRevenue={floorStats.liveRunningRevenue}
              todayCollectedRevenue={floorStats.todayCollectedRevenue}
              todaySessionsCount={floorStats.todaySessionsCount}
              filter={floorFilter}
              onFilterChange={setFloorFilter}
            />

            {filteredStations.length === 0 ? (
              <section className="bg-[#FFFFFF] border border-[#EAE8E3] rounded-xl shadow-[0_1px_2px_rgba(16,24,40,0.04)] py-16 px-6 text-center">
                <p className="text-sm font-semibold text-[#18181B]">
                  No stations match the current filter
                </p>
                <p className="mt-1 text-xs text-[#64748B]">
                  {store.stations.length === 0
                    ? 'Open Settings to add Snooker tables or PlayStation 5 setups.'
                    : 'Switch back to All to view your entire floor.'}
                </p>
                <div className="mt-4 flex items-center justify-center gap-2">
                  {floorFilter !== 'all' && (
                    <button
                      type="button"
                      onClick={() => setFloorFilter('all')}
                      className="h-10 px-4 text-xs font-semibold text-[#FFFFFF] bg-[#18181B] rounded-lg hover:bg-[#27272A] active:scale-[0.97] transition-all inline-flex items-center justify-center whitespace-nowrap"
                    >
                      Show All Stations
                    </button>
                  )}
                  {store.stations.length === 0 && (
                    <button
                      type="button"
                      onClick={() => setSettingsOpen(true)}
                      className="h-10 px-4 text-xs font-semibold text-[#FFFFFF] bg-[#18181B] rounded-lg hover:bg-[#27272A] active:scale-[0.97] transition-all inline-flex items-center justify-center whitespace-nowrap"
                    >
                      Add Stations
                    </button>
                  )}
                </div>
              </section>
            ) : floorFilter === 'all' ? (
              <div className="space-y-7">
                {/* Snooker Tables Section */}
                {snookerGroup.length > 0 && (
                  <section aria-labelledby="section-snooker" className="space-y-3.5">
                    <div className="flex items-baseline justify-between gap-4">
                      <div className="flex items-baseline gap-2.5">
                        <h2
                          id="section-snooker"
                          className="text-base font-bold tracking-tight text-[#18181B]"
                        >
                          Snooker Tables
                        </h2>
                        <span className="text-xs text-[#64748B] tabular-nums">
                          <span className="text-[#15803D] font-semibold">
                            {floorStats.snookerActive} active
                          </span>
                          <span aria-hidden="true"> · </span>
                          <span>{floorStats.snookerTotal} total</span>
                        </span>
                      </div>
                    </div>
                    {renderStationGrid(snookerGroup)}
                  </section>
                )}

                {/* PlayStation 5 Section */}
                {ps5Group.length > 0 && (
                  <section aria-labelledby="section-ps5" className="space-y-3.5">
                    <div className="flex items-baseline justify-between gap-4">
                      <div className="flex items-baseline gap-2.5">
                        <h2
                          id="section-ps5"
                          className="text-base font-bold tracking-tight text-[#18181B]"
                        >
                          PlayStation 5 Lounge
                        </h2>
                        <span className="text-xs text-[#64748B] tabular-nums">
                          <span className="text-[#1D4ED8] font-semibold">
                            {floorStats.ps5Active} active
                          </span>
                          <span aria-hidden="true"> · </span>
                          <span>{floorStats.ps5Total} total</span>
                        </span>
                      </div>
                    </div>
                    {renderStationGrid(ps5Group, snookerGroup.length)}
                  </section>
                )}
              </div>
            ) : (
              renderStationGrid(filteredStations)
            )}
          </>
        ) : (
          <DailyLedgerView
            transactions={store.transactions}
            clubName={store.settings.clubName}
            onViewReceipt={(tx) => setReprintTx(tx)}
            onGoToFloor={() => setActiveView('floor')}
          />
        )}
      </main>

      {/* Slide-Over Canteen Menu Drawer */}
      <CanteenDrawer
        station={canteenStation}
        session={canteenSession}
        canteenMenu={store.canteenMenu}
        onClose={() => setCanteenDrawerStationId(null)}
        onAddCanteenItem={store.addCanteenItem}
        onUpdateCanteenQty={store.updateCanteenQty}
      />

      {/* Slide-Over Table / Console Transfer Drawer */}
      <TransferDrawer
        sourceStation={transferStation}
        session={transferSession}
        now={store.now}
        roundingIncrement={store.settings.roundingIncrement}
        availableStations={availableStations}
        onClose={() => setTransferDrawerStationId(null)}
        onConfirmTransfer={handleTransfer}
      />

      {/* Slide-Over Live Checkout & Receipt Drawer */}
      {pendingCheckout && checkoutStation && checkoutSession && (
        <CheckoutModal
          mode="checkout"
          station={checkoutStation}
          session={checkoutSession}
          frozenAt={pendingCheckout.frozenAt}
          settings={store.settings}
          onClose={() => setPendingCheckout(null)}
          onConfirm={(payload) => {
            const settled = store.completeCheckout(payload);
            setPendingCheckout(null);
            if (settled) {
              showToast(
                `${settled.receiptNumber} settled · ${formatINR(settled.totalAmount)} via ${settled.paymentMethod.toUpperCase()}`,
                settled,
              );
            }
          }}
        />
      )}

      {/* Slide-Over Historical Receipt View / Reprint Drawer */}
      {reprintTx && (
        <CheckoutModal
          mode="reprint"
          transaction={reprintTx}
          settings={store.settings}
          onClose={() => setReprintTx(null)}
        />
      )}

      {/* Slide-Over Station, Rate & Canteen Menu Settings Drawer */}
      <SettingsDrawer
        isOpen={settingsOpen}
        stations={store.stations}
        activeSessions={store.activeSessions}
        canteenMenu={store.canteenMenu}
        settings={store.settings}
        dbStatus={store.dbStatus}
        onSyncFromAtlas={() => {
          void store.syncFromAtlas().then((result) => {
            showToast(result.message);
          });
        }}
        onClose={() => setSettingsOpen(false)}
        onAddStation={store.addStation}
        onUpdateStation={store.updateStation}
        onRemoveStation={store.removeStation}
        onAddCanteenItem={store.addCanteenMenuItem}
        onUpdateCanteenItem={store.updateCanteenMenuItem}
        onRemoveCanteenItem={store.removeCanteenMenuItem}
        onUpdateSettings={store.updateSettings}
        onClearTransactions={() => {
          store.clearTransactions();
          showToast('Daily ledger history cleared');
        }}
        onResetAllData={() => {
          store.resetAllData();
          showToast('Reset floor and ledger to default setup');
        }}
      />

      {/* Ephemeral Settlement / Action Slide-Up Toast */}
      {toast && (
        <div
          key={toast.id}
          role="status"
          aria-live="polite"
          className="no-print toast-slide-up fixed left-3 right-3 bottom-4 sm:left-auto sm:right-5 sm:bottom-5 z-40 sm:max-w-md bg-[#18181B] text-[#FFFFFF] px-4 py-3 rounded-xl shadow-lg flex items-center justify-between gap-2.5 text-xs font-medium"
        >
          <div className="flex items-center gap-2.5 min-w-0">
            <CheckCircle2 className="w-4 h-4 text-[#4ADE80] shrink-0" aria-hidden="true" />
            <span className="tabular-nums truncate">{toast.text}</span>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            {toast.receiptTx && (
              <button
                type="button"
                onClick={() => {
                  setReprintTx(toast.receiptTx ?? null);
                  setToast(null);
                }}
                className="h-7 px-2.5 text-xs font-semibold text-[#18181B] bg-[#FFFFFF] hover:bg-[#F3F1EC] rounded-lg active:scale-[0.97] transition-all inline-flex items-center justify-center whitespace-nowrap"
              >
                Print
              </button>
            )}
            <button
              type="button"
              onClick={() => setToast(null)}
              aria-label="Dismiss notification"
              className="h-7 w-7 inline-flex items-center justify-center text-[#94A3B8] hover:text-[#FFFFFF] hover:bg-[#27272A] rounded-lg active:scale-[0.97] transition-all"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      )}

      <OfflineIndicator />
    </div>
  );
}
