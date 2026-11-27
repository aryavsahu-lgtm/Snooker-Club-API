/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useCallback, useEffect, useMemo, useState } from 'react';
import { CheckCircle2, X } from 'lucide-react';
import { CanteenDrawer } from './components/CanteenDrawer';
import { CheckoutModal } from './components/CheckoutModal';
import { CreateAccountPage } from './components/CreateAccountPage';
import { DailyLedgerView } from './components/DailyLedgerView';
import { FloorSummaryBar } from './components/FloorSummaryBar';
import { AuthSession, LoginPage } from './components/LoginPage';
import { OfflineIndicator } from './components/OfflineIndicator';
import { SettingsDrawer } from './components/SettingsDrawer';
import { StationCard } from './components/StationCard';
import { TopBar } from './components/TopBar';
import { TransferDrawer } from './components/TransferDrawer';
import { usePosStore } from './hooks/usePosStore';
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
  // Hold Bearer session strictly in JS/React memory (never localStorage/sessionStorage)
  const [authSession, setAuthSession] = useState<AuthSession | null>(null);
  const [authPage, setAuthPage] = useState<'login' | 'register'>('login');
  const [loginNotice, setLoginNotice] = useState<{ username: string; message: string } | null>(
    null,
  );
  const handleUnauthorized = useCallback(() => {
    setAuthSession(null);
    setAuthPage('login');
  }, []);

  const store = usePosStore(authSession?.token ?? null, handleUnauthorized);
  const [activeView, setActiveView] = useState<ActiveNavView>('floor');
  const [floorFilter, setFloorFilter] = useState<FloorFilter>('all');
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [canteenDrawerStationId, setCanteenDrawerStationId] = useState<string | null>(null);
  const [transferDrawerStationId, setTransferDrawerStationId] = useState<string | null>(null);
  const [pendingCheckout, setPendingCheckout] = useState<PendingCheckout | null>(null);
  const [reprintTx, setReprintTx] = useState<CompletedTransaction | null>(null);
  const [toast, setToast] = useState<ToastMessage | null>(null);

  const handleLogout = useCallback(() => {
    const token = authSession?.token;
    setAuthSession(null);
    setAuthPage('login');
    setLoginNotice(null);
    setSettingsOpen(false);
    setCanteenDrawerStationId(null);
    setTransferDrawerStationId(null);
    setPendingCheckout(null);
    setReprintTx(null);
    setToast(null);
    if (token) {
      void fetch('/api/auth/logout', {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}` },
      }).catch(() => {
        // Session is already cleared locally
      });
    }
  }, [authSession?.token]);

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
  }, [store.stations, store.activeSessions, store.now, store.settings.roundingIncrement, store.transactions]);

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

  if (!authSession) {
    if (authPage === 'register') {
      return (
        <>
          <CreateAccountPage
            clubName={store.settings.clubName}
            onAccountCreated={({ username, fullName }) => {
              setLoginNotice({
                username,
                message: `Account created for ${fullName}. Sign in below to enter the dashboard.`,
              });
              setAuthPage('login');
            }}
            onBackToLogin={() => {
              setAuthPage('login');
            }}
          />
          <OfflineIndicator />
        </>
      );
    }

    return (
      <>
        <LoginPage
          clubName={store.settings.clubName}
          clubSubtitle={store.settings.clubSubtitle}
          initialUsername={loginNotice?.username ?? ''}
          successNotice={loginNotice?.message ?? null}
          onAuthenticated={(session) => {
            setLoginNotice(null);
            setAuthSession(session);
          }}
          onGoToCreateAccount={() => {
            setLoginNotice(null);
            setAuthPage('register');
          }}
        />
        <OfflineIndicator />
      </>
    );
  }

  return (
    <div className="min-h-screen bg-[#F9F8F6] text-[#18181B] flex flex-col overflow-x-hidden">
      <TopBar
        clubName={store.settings.clubName}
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
