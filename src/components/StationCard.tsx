import { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowRightLeft,
  Check,
  Clock,
  Coffee,
  Gamepad2,
  Minus,
  Pause,
  Play,
  Plus,
  Receipt,
  Square,
  User,
} from 'lucide-react';
import {
  ActiveSession,
  CanteenItem,
  Ps5Mode,
  RoundingIncrement,
  Station,
} from '../types/pos';
import {
  computeSessionMetrics,
  formatClockTime,
  formatDurationHMS,
  formatINR,
  formatRateINR,
  getPs5TierRates,
  getStationRate,
  normalizePs5Mode,
  PS5_TIERS,
} from '../utils/billing';

interface StationCardProps {
  station: Station;
  session: ActiveSession | undefined;
  now: number;
  roundingIncrement: RoundingIncrement;
  canteenMenu: CanteenItem[];
  availableStations: Station[];
  cardIndex?: number;
  onStart: (
    stationId: string,
    options?: { durationLimitMinutes?: number | null; ps5Mode?: Ps5Mode },
  ) => void;
  onPause: (stationId: string) => void;
  onResume: (stationId: string) => void;
  onTogglePs5Mode: (stationId: string, mode: Ps5Mode) => void;
  onExtendPrepaid: (stationId: string, addMinutes: number | null) => void;
  onOpenTransferDrawer: (stationId: string) => void;
  onAddCanteenItem: (stationId: string, item: CanteenItem) => void;
  onUpdateCanteenQty: (stationId: string, itemId: string, delta: number) => void;
  onUpdateCustomer: (stationId: string, name: string) => void;
  onOpenCanteenDrawer: (stationId: string) => void;
  onOpenCheckout: (stationId: string) => void;
}

export function StationCard({
  station,
  session,
  now,
  roundingIncrement,
  canteenMenu,
  availableStations,
  cardIndex = 0,
  onStart,
  onPause,
  onResume,
  onTogglePs5Mode,
  onExtendPrepaid,
  onOpenTransferDrawer,
  onAddCanteenItem,
  onUpdateCanteenQty,
  onUpdateCustomer,
  onOpenCanteenDrawer,
  onOpenCheckout,
}: StationCardProps) {
  const [idlePs5Mode, setIdlePs5Mode] = useState<Ps5Mode>('1p');
  const [justAddedId, setJustAddedId] = useState<string | null>(null);
  const [billPopTick, setBillPopTick] = useState(0);
  const [canteenPopTick, setCanteenPopTick] = useState(0);
  const flashTimerRef = useRef<number | null>(null);
  const prevTotalRef = useRef<number | null>(null);
  const prevCanteenCountRef = useRef<number | null>(null);

  const metrics = session
    ? computeSessionMetrics(session, now, roundingIncrement)
    : null;

  const currentTotalCharge = metrics?.totalCharge ?? null;
  const currentCanteenCount = metrics?.canteenCount ?? null;

  useEffect(() => {
    if (currentTotalCharge === null) {
      prevTotalRef.current = null;
      return;
    }
    if (prevTotalRef.current !== null && prevTotalRef.current !== currentTotalCharge) {
      setBillPopTick((t) => t + 1);
    }
    prevTotalRef.current = currentTotalCharge;
  }, [currentTotalCharge]);

  useEffect(() => {
    if (currentCanteenCount === null) {
      prevCanteenCountRef.current = null;
      return;
    }
    if (prevCanteenCountRef.current !== null && prevCanteenCountRef.current !== currentCanteenCount) {
      setCanteenPopTick((t) => t + 1);
    }
    prevCanteenCountRef.current = currentCanteenCount;
  }, [currentCanteenCount]);

  useEffect(() => {
    return () => {
      if (flashTimerRef.current !== null) {
        window.clearTimeout(flashTimerRef.current);
      }
    };
  }, []);

  // Prioritize common fast-moving essentials (Water, Chai, Cold Coffee) for the 1-tap Quick Add row
  const quickAddItems = useMemo(() => {
    const priorityKeywords = ['water', 'chai', 'cold coffee', 'coffee', 'tea'];
    const picked: CanteenItem[] = [];
    const usedIds = new Set<string>();

    for (const kw of priorityKeywords) {
      if (picked.length >= 3) break;
      const match = canteenMenu.find(
        (item) => !usedIds.has(item.id) && item.name.toLowerCase().includes(kw),
      );
      if (match) {
        picked.push(match);
        usedIds.add(match.id);
      }
    }

    for (const item of canteenMenu) {
      if (picked.length >= 3) break;
      if (!usedIds.has(item.id)) {
        picked.push(item);
        usedIds.add(item.id);
      }
    }

    return picked;
  }, [canteenMenu]);

  const handleQuickAdd = (item: CanteenItem) => {
    onAddCanteenItem(station.id, item);
    setJustAddedId(item.id);
    if (flashTimerRef.current !== null) {
      window.clearTimeout(flashTimerRef.current);
    }
    flashTimerRef.current = window.setTimeout(() => {
      setJustAddedId(null);
    }, 450);
  };

  const isSnooker = station.type === 'snooker';
  const accentColor = isSnooker ? '#15803D' : '#1D4ED8';
  const cascadeDelay = `${Math.min(cardIndex * 35, 240)}ms`;
  const ps5TierRates = station.type === 'ps5' ? getPs5TierRates(station) : null;

  // Idle Station Card
  if (!session || !metrics) {
    const activeIdleRate = getStationRate(station, idlePs5Mode);
    return (
      <article
        style={{ animationDelay: cascadeDelay }}
        className="card-cascade-in bg-[#FFFFFF] border border-[#EAE8E3] rounded-xl shadow-[0_1px_2px_rgba(16,24,40,0.04)] flex flex-col justify-between transition-colors hover:border-[#D6D3CC]"
      >
        <div className="p-5">
          {/* Header */}
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <h2 className="text-[16px] font-semibold text-[#18181B] truncate">
                {station.name}
              </h2>
              <p className="mt-0.5 text-xs text-[#64748B] tabular-nums truncate">
                <span className={isSnooker ? 'text-[#15803D] font-medium' : 'text-[#1D4ED8] font-medium'}>
                  {isSnooker ? 'Snooker' : 'PlayStation 5'}
                </span>
                {station.subtitle && (
                  <>
                    <span aria-hidden="true"> · </span>
                    <span>{station.subtitle}</span>
                  </>
                )}
              </p>
            </div>
            <span className="text-xs font-medium text-[#64748B] whitespace-nowrap shrink-0">
              Available
            </span>
          </div>

          {/* Rate Display / PS5 4-Tier Pre-Start Selector */}
          <div className="mt-4 pt-4 border-t border-[#F3F1EC]">
            {station.type === 'ps5' && ps5TierRates ? (
              <div>
                <div className="flex items-center justify-between text-xs text-[#64748B] mb-2">
                  <span>Controller Tier</span>
                  <span className="font-mono font-medium text-[#18181B] tabular-nums">
                    {formatRateINR(activeIdleRate, 'hour')}
                  </span>
                </div>
                <div className="grid grid-cols-4 gap-1 p-1 bg-[#F9F8F6] border border-[#EAE8E3] rounded-lg">
                  {PS5_TIERS.map((tier) => {
                    const selected = idlePs5Mode === tier.key;
                    return (
                      <button
                        key={tier.key}
                        type="button"
                        onClick={() => setIdlePs5Mode(tier.key)}
                        className={`h-11 px-1 rounded-md transition-all active:scale-[0.97] flex flex-col items-center justify-center leading-tight whitespace-nowrap tabular-nums focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#18181B] ${
                          selected
                            ? 'bg-[#FFFFFF] text-[#1D4ED8] shadow-[0_1px_2px_rgba(16,24,40,0.08)]'
                            : 'text-[#64748B] hover:text-[#18181B]'
                        }`}
                      >
                        <span className="text-xs font-semibold">{tier.label}</span>
                        <span className="text-[10px] font-mono opacity-85">
                          {formatINR(ps5TierRates[tier.key])}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>
            ) : (
              <div className="flex items-baseline justify-between">
                <span className="text-xs text-[#64748B]">Per-Minute Rate</span>
                <span className="font-mono text-lg font-semibold text-[#18181B] tabular-nums">
                  ₹{Number.isInteger(station.rate) ? station.rate : station.rate.toFixed(2).replace(/\.?0+$/, '')}
                  <span className="text-xs font-sans font-normal text-[#64748B]">/min</span>
                </span>
              </div>
            )}
          </div>
        </div>

        {/* Zero-Friction Start Footer: Consistent rounded-lg Primary CTA + Duration Buttons */}
        <div className="px-5 pb-5 pt-1 space-y-2">
          <button
            type="button"
            onClick={() =>
              onStart(station.id, {
                durationLimitMinutes: null,
                ps5Mode: station.type === 'ps5' ? idlePs5Mode : '1p',
              })
            }
            className="w-full h-11 px-4 text-sm font-semibold text-[#FFFFFF] bg-[#18181B] hover:bg-[#27272A] active:scale-[0.97] rounded-lg transition-all inline-flex items-center justify-center gap-2 whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:ring-[#18181B]"
          >
            <Play className="w-3.5 h-3.5 fill-current shrink-0" aria-hidden="true" />
            <span>Start Session</span>
          </button>

          {/* 1-Click Prepaid Duration Buttons */}
          <div className="grid grid-cols-3 gap-2">
            {[
              { label: '30m', mins: 30 },
              { label: '1h', mins: 60 },
              { label: '2h', mins: 120 },
            ].map((preset) => (
              <button
                key={preset.mins}
                type="button"
                onClick={() =>
                  onStart(station.id, {
                    durationLimitMinutes: preset.mins,
                    ps5Mode: station.type === 'ps5' ? idlePs5Mode : '1p',
                  })
                }
                className="h-9 px-3 text-xs font-medium text-[#3F3F46] bg-[#F9F8F6] border border-[#EAE8E3] rounded-lg hover:bg-[#F3F1EC] hover:text-[#18181B] active:scale-[0.97] transition-all inline-flex items-center justify-center whitespace-nowrap tabular-nums focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#18181B]"
                title={`Start ${preset.label} prepaid session immediately`}
              >
                {preset.label}
              </button>
            ))}
          </div>
        </div>
      </article>
    );
  }

  // Active Station Card
  const isPaused = session.status === 'paused';

  let topBarColor = accentColor;
  let pillBgClass = 'bg-[#DCFCE7]';
  let pillTextClass = 'text-[#166534]';
  let pillLabel = 'LIVE';
  let showPulseDot = true;
  let timerColorClass = 'text-[#18181B]';

  if (metrics.isOvertime) {
    topBarColor = '#DC2626';
    pillBgClass = 'bg-[#FEE2E2]';
    pillTextClass = 'text-[#991B1B]';
    pillLabel = isPaused ? 'PAUSED · OT' : 'OVERTIME';
    showPulseDot = false;
    timerColorClass = 'text-[#DC2626]';
  } else if (isPaused) {
    topBarColor = '#D97706';
    pillBgClass = 'bg-[#FEF3C7]';
    pillTextClass = 'text-[#92400E]';
    pillLabel = 'PAUSED';
    showPulseDot = false;
    timerColorClass = 'text-[#D97706]';
  } else if (metrics.isExpiringSoon) {
    topBarColor = '#D97706';
    pillBgClass = 'bg-[#FEF3C7]';
    pillTextClass = 'text-[#92400E]';
    pillLabel = 'EXPIRING';
    showPulseDot = true;
    timerColorClass = 'text-[#D97706]';
  }

  const displayTimer = metrics.isPrepaid
    ? metrics.isOvertime
      ? `+${formatDurationHMS(metrics.overtimeMs)}`
      : formatDurationHMS(metrics.remainingMs ?? 0)
    : formatDurationHMS(metrics.activeDurationMs);

  const otherAvailableStations = availableStations.filter((s) => s.id !== station.id);

  return (
    <article
      style={{ animationDelay: cascadeDelay }}
      className="card-cascade-in bg-[#FFFFFF] border border-[#EAE8E3] rounded-xl overflow-hidden flex flex-col justify-between shadow-[0_1px_2px_rgba(16,24,40,0.04)]"
    >
      {/* Crisp 3px colored top accent bar with subtle light sweep on running sessions */}
      <div
        className="relative h-[3px] w-full overflow-hidden"
        style={{ backgroundColor: topBarColor }}
      >
        {!isPaused && (
          <span
            aria-hidden="true"
            className="accent-bar-shimmer absolute inset-y-0 left-0 w-1/3 bg-gradient-to-r from-transparent via-white/65 to-transparent"
          />
        )}
      </div>

      <div className="p-5 flex-1 flex flex-col">
        {/* Card Header with Soft Tinted Status Pill + Tiny 6px Pulsing Live Dot */}
        <div className="flex items-start justify-between gap-2.5">
          <div className="min-w-0">
            <h2 className="text-[16px] font-semibold text-[#18181B] truncate">
              {station.name}
            </h2>
            <p className="mt-0.5 text-xs text-[#64748B] tabular-nums truncate">
              <span className={isSnooker ? 'text-[#15803D] font-medium' : 'text-[#1D4ED8] font-medium'}>
                {isSnooker ? 'Snooker' : 'PS5'}
              </span>
              <span aria-hidden="true"> · </span>
              <span>{formatRateINR(metrics.currentRate, metrics.currentBillingUnit)}</span>
              <span aria-hidden="true"> · </span>
              <span>
                {metrics.isPrepaid && session.durationLimitMinutes
                  ? `${session.durationLimitMinutes >= 60 ? `${session.durationLimitMinutes / 60}h` : `${session.durationLimitMinutes}m`} Prepaid`
                  : 'Open'}
              </span>
            </p>
          </div>

          <span
            className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-semibold tracking-wide whitespace-nowrap shrink-0 ${pillBgClass} ${pillTextClass}`}
          >
            {showPulseDot && (
              <span
                aria-hidden="true"
                className={`w-1.5 h-1.5 rounded-full live-beacon ${
                  metrics.isExpiringSoon ? 'bg-[#D97706]' : 'bg-[#16A34A]'
                }`}
              />
            )}
            <span>{pillLabel}</span>
          </span>
        </div>

        {/* Mid-Session PS5 4-Tier Controller Switcher */}
        {station.type === 'ps5' && ps5TierRates && (
          <div className="mt-3.5 grid grid-cols-4 gap-1 p-1 bg-[#F9F8F6] border border-[#EAE8E3] rounded-lg">
            {PS5_TIERS.map((tier) => {
              const activeTier = normalizePs5Mode(session.ps5Mode) === tier.key;
              return (
                <button
                  key={tier.key}
                  type="button"
                  onClick={() => onTogglePs5Mode(station.id, tier.key)}
                  className={`h-11 px-1 rounded-md transition-all active:scale-[0.97] flex flex-col items-center justify-center leading-tight whitespace-nowrap tabular-nums focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#18181B] ${
                    activeTier
                      ? 'bg-[#FFFFFF] text-[#1D4ED8] shadow-[0_1px_2px_rgba(16,24,40,0.08)]'
                      : 'text-[#64748B] hover:text-[#18181B]'
                  }`}
                >
                  <span className="inline-flex items-center gap-0.5 text-xs font-semibold">
                    <Gamepad2 className="w-3 h-3 shrink-0" aria-hidden="true" />
                    <span>{tier.label}</span>
                  </span>
                  <span className="text-[10px] font-mono opacity-85">
                    {formatINR(ps5TierRates[tier.key])}
                  </span>
                </button>
              );
            })}
          </div>
        )}

        {/* Typography Hierarchy: Hero 24px Live Amount + Secondary 16px Mono Timer + Compact Start → End Timeline */}
        <div className="mt-4 pt-4 border-t border-[#F3F1EC] space-y-2.5">
          <div className="flex items-baseline justify-between gap-3">
            {/* Hero Element: Live Running Amount (24px semibold with 1.06x pop on update) */}
            <div className="min-w-0">
              <p className="font-mono text-[24px] font-semibold tracking-tight leading-none text-[#18181B] tabular-nums">
                <span
                  key={billPopTick}
                  className={billPopTick > 0 ? 'animate-value-pop' : undefined}
                >
                  {formatINR(metrics.totalCharge)}
                </span>
              </p>
              <p className="mt-1 text-[11px] text-[#64748B] font-mono tabular-nums truncate">
                Time {formatINR(metrics.timeCharge)}
                {metrics.canteenCharge > 0 ? ` + Canteen ${formatINR(metrics.canteenCharge)}` : ''}
              </p>
            </div>

            {/* Secondary Element: Live Timer (16px medium monospace) */}
            <div className="text-right shrink-0">
              <p
                className={`font-mono text-[16px] font-medium tracking-tight leading-none tabular-nums ${timerColorClass}`}
              >
                {displayTimer}
              </p>
              <div className="mt-1 flex items-center justify-end gap-1.5 text-[11px] text-[#64748B]">
                <span>
                  {metrics.isPrepaid
                    ? metrics.isOvertime
                      ? 'Overtime'
                      : 'Left'
                    : 'Elapsed'}
                </span>
                {metrics.isPrepaid && (
                  <>
                    <button
                      type="button"
                      onClick={() => onExtendPrepaid(station.id, 30)}
                      className="h-6 px-2 text-[11px] font-medium text-[#1D4ED8] bg-[#F9F8F6] border border-[#EAE8E3] hover:bg-[#EFF6FF] hover:border-[#BFDBFE] rounded-md active:scale-[0.97] transition-all inline-flex items-center justify-center whitespace-nowrap"
                    >
                      +30m
                    </button>
                    <button
                      type="button"
                      onClick={() => onExtendPrepaid(station.id, null)}
                      className="h-6 px-2 text-[11px] font-medium text-[#64748B] bg-[#F9F8F6] border border-[#EAE8E3] hover:text-[#18181B] hover:border-[#D6D3CC] rounded-md active:scale-[0.97] transition-all inline-flex items-center justify-center whitespace-nowrap"
                    >
                      Open
                    </button>
                  </>
                )}
              </div>
            </div>
          </div>

          {/* Subtle Prepaid Progress Bar */}
          {metrics.isPrepaid && metrics.progressPercent !== null && (
            <div className="h-1.5 w-full bg-[#F3F1EC] rounded-full overflow-hidden">
              <div
                className="h-full transition-all duration-500 rounded-full"
                style={{
                  width: `${metrics.progressPercent}%`,
                  backgroundColor: topBarColor,
                }}
              />
            </div>
          )}

          {/* Compact Start → End Metadata Row (12px muted slate #64748B) */}
          <div className="flex items-center justify-between gap-2 text-[12px] text-[#64748B] font-mono tabular-nums pt-0.5">
            <span className="truncate">
              Start {formatClockTime(session.startedAt)} → {metrics.endTimeLabel === 'Paused At' ? 'Paused' : 'End'}{' '}
              <span
                className={
                  metrics.isOvertime
                    ? 'text-[#DC2626] font-medium'
                    : isPaused
                      ? 'text-[#D97706] font-medium'
                      : 'text-[#18181B]'
                }
              >
                {formatClockTime(metrics.displayEndTime)}
              </span>
            </span>
          </div>
        </div>

        {/* Inline Player / Group Name Input */}
        <div className="mt-3 pt-3 border-t border-[#F3F1EC] flex items-center gap-2">
          <User className="w-3.5 h-3.5 text-[#94A3B8] shrink-0" aria-hidden="true" />
          <input
            type="text"
            value={session.customerName}
            onChange={(e) => onUpdateCustomer(station.id, e.target.value)}
            placeholder="Add player or group name..."
            aria-label={`Player name for ${station.name}`}
            className="w-full min-h-[34px] text-xs text-[#18181B] placeholder:text-[#94A3B8] bg-transparent focus:outline-none focus:bg-[#F9F8F6] rounded-md px-1.5 py-1 -mx-1.5 transition-colors"
          />
        </div>

        {/* Single-Tap Quick Add Canteen Row + Slide-Over Menu Drawer Trigger */}
        <div className="mt-3 pt-3 border-t border-[#F3F1EC]">
          <div className="flex items-center justify-between gap-2 text-xs mb-2">
            <div className="flex items-center gap-1.5 min-w-0">
              <span className="font-semibold text-[#3F3F46] whitespace-nowrap">Quick Add</span>
              {metrics.canteenCharge > 0 && (
                <span
                  key={canteenPopTick}
                  className={`font-mono text-[#18181B] font-medium tabular-nums truncate ${
                    canteenPopTick > 0 ? 'animate-value-pop' : ''
                  }`}
                >
                  · {metrics.canteenCount} ({formatINR(metrics.canteenCharge)})
                </span>
              )}
            </div>

            <button
              type="button"
              onClick={() => onOpenCanteenDrawer(station.id)}
              className="h-8 px-2.5 inline-flex items-center justify-center gap-1.5 text-xs font-medium text-[#3F3F46] hover:text-[#18181B] rounded-lg bg-[#F9F8F6] border border-[#EAE8E3] hover:border-[#D6D3CC] active:scale-[0.97] transition-all whitespace-nowrap shrink-0"
            >
              <Coffee className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
              <span>Menu</span>
            </button>
          </div>

          {/* 1-Tap Quick Add Row for Common Essentials */}
          {quickAddItems.length > 0 && (
            <div className="grid grid-cols-3 gap-1.5">
              {quickAddItems.map((item) => {
                const orderedQty =
                  session.canteenOrders.find((o) => o.itemId === item.id)?.quantity ?? 0;
                const isJustAdded = justAddedId === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => handleQuickAdd(item)}
                    aria-label={`Quick add ${item.name} (${formatINR(item.price)})`}
                    className={`h-[48px] px-2 rounded-lg border text-left transition-all active:scale-[0.97] flex flex-col justify-center min-w-0 overflow-hidden focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#18181B] ${
                      isJustAdded
                        ? 'bg-[#DCFCE7] border-[#15803D] text-[#166534]'
                        : orderedQty > 0
                          ? 'bg-[#FFFFFF] border-[#D6D3CC] text-[#18181B] hover:bg-[#F9F8F6]'
                          : 'bg-[#F9F8F6] border-[#EAE8E3] text-[#18181B] hover:bg-[#F3F1EC] hover:border-[#D6D3CC]'
                    }`}
                  >
                    <span className="flex items-center justify-between gap-1 w-full">
                      <span className="inline-flex items-center gap-0.5 text-xs font-semibold truncate">
                        {isJustAdded ? (
                          <Check className="w-3 h-3 text-[#15803D] shrink-0" aria-hidden="true" />
                        ) : (
                          <Plus className="w-3 h-3 text-[#64748B] shrink-0" aria-hidden="true" />
                        )}
                        <span className="truncate">{item.name}</span>
                      </span>
                      {orderedQty > 0 && (
                        <span
                          key={orderedQty}
                          className="animate-badge-pop font-mono text-[10px] font-semibold text-[#15803D] tabular-nums shrink-0"
                        >
                          ×{orderedQty}
                        </span>
                      )}
                    </span>
                    <span className="mt-0.5 pl-3.5 text-[11px] font-mono text-[#64748B] tabular-nums truncate">
                      {formatINR(item.price)}
                    </span>
                  </button>
                );
              })}
            </div>
          )}

          {/* Active Canteen Tab Items with 1-Click Qty Adjust */}
          {session.canteenOrders.length > 0 && (
            <ul className="mt-2.5 pt-2.5 border-t border-dashed border-[#EAE8E3] space-y-2">
              {session.canteenOrders.map((order) => (
                <li
                  key={order.itemId}
                  className="flex items-center justify-between gap-2 text-xs"
                >
                  <span className="text-[#3F3F46] truncate">{order.name}</span>
                  <div className="flex items-center gap-2 shrink-0">
                    <div className="inline-flex items-center border border-[#EAE8E3] rounded-lg bg-[#FFFFFF] overflow-hidden">
                      <button
                        type="button"
                        onClick={() => onUpdateCanteenQty(station.id, order.itemId, -1)}
                        aria-label={`Remove one ${order.name}`}
                        className="h-8 w-8 inline-flex items-center justify-center text-[#64748B] hover:text-[#18181B] hover:bg-[#F9F8F6] active:scale-[0.97] transition-all"
                      >
                        <Minus className="w-3 h-3" />
                      </button>
                      <span
                        key={order.quantity}
                        className="animate-badge-pop min-w-[24px] text-center font-mono font-medium text-[#18181B] tabular-nums"
                      >
                        {order.quantity}
                      </span>
                      <button
                        type="button"
                        onClick={() => onUpdateCanteenQty(station.id, order.itemId, 1)}
                        aria-label={`Add one ${order.name}`}
                        className="h-8 w-8 inline-flex items-center justify-center text-[#64748B] hover:text-[#18181B] hover:bg-[#F9F8F6] active:scale-[0.97] transition-all"
                      >
                        <Plus className="w-3 h-3" />
                      </button>
                    </div>
                    <span className="w-12 text-right font-mono font-medium text-[#18181B] tabular-nums">
                      {formatINR(order.unitPrice * order.quantity)}
                    </span>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>

      {/* Action Footer: Consistent h-10 rounded-lg buttons */}
      <div className="px-5 py-3.5 bg-[#F9F8F6]/70 border-t border-[#EAE8E3] grid grid-cols-2 sm:flex sm:items-center sm:justify-between gap-2">
        {isPaused ? (
          <button
            type="button"
            onClick={() => onResume(station.id)}
            className="h-10 inline-flex items-center justify-center gap-1.5 px-3 text-xs font-semibold text-[#FFFFFF] bg-[#D97706] rounded-lg hover:bg-[#B45309] active:scale-[0.97] transition-all whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#D97706]"
          >
            <Play className="w-3.5 h-3.5 fill-current shrink-0" aria-hidden="true" />
            <span>Resume</span>
          </button>
        ) : (
          <button
            type="button"
            onClick={() => onPause(station.id)}
            className="h-10 inline-flex items-center justify-center gap-1.5 px-3 text-xs font-medium text-[#3F3F46] bg-[#FFFFFF] border border-[#EAE8E3] rounded-lg hover:bg-[#F9F8F6] hover:text-[#18181B] active:scale-[0.97] transition-all whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#18181B]"
          >
            <Pause className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
            <span>Pause</span>
          </button>
        )}

        {/* Transfer Slide-Over Drawer Trigger */}
        <button
          type="button"
          disabled={otherAvailableStations.length === 0}
          onClick={() => onOpenTransferDrawer(station.id)}
          title={
            otherAvailableStations.length === 0
              ? 'No free stations available for transfer'
              : 'Transfer session to another available station'
          }
          className="h-10 w-full sm:w-auto inline-flex items-center justify-center gap-1.5 px-3 text-xs font-medium text-[#3F3F46] bg-[#FFFFFF] border border-[#EAE8E3] rounded-lg hover:bg-[#F9F8F6] hover:text-[#18181B] disabled:opacity-45 disabled:cursor-not-allowed active:scale-[0.97] transition-all whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#18181B]"
        >
          <ArrowRightLeft className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
          <span>Transfer</span>
        </button>

        {/* Stop & Bill Primary CTA: Deep Charcoal (or Crimson when Overtime) */}
        <button
          type="button"
          onClick={() => onOpenCheckout(station.id)}
          className={`col-span-2 sm:col-span-1 sm:ml-auto h-10 inline-flex items-center justify-center gap-1.5 px-3.5 text-xs font-semibold text-[#FFFFFF] rounded-lg active:scale-[0.97] transition-all whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-1 ${
            metrics.isOvertime
              ? 'bg-[#DC2626] hover:bg-[#B91C1C] focus-visible:ring-[#DC2626]'
              : 'bg-[#18181B] hover:bg-[#27272A] focus-visible:ring-[#18181B]'
          }`}
        >
          {metrics.isOvertime ? (
            <Clock className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
          ) : (
            <Square className="w-3 h-3 fill-current shrink-0" aria-hidden="true" />
          )}
          <span>Stop &amp; Bill</span>
          <Receipt className="w-3.5 h-3.5 opacity-80 shrink-0" aria-hidden="true" />
        </button>
      </div>
    </article>
  );
}
