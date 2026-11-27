import { FloorFilter } from '../types/pos';
import {
  formatClockTimeWithSeconds,
  formatDateShort,
  formatINR,
} from '../utils/billing';

interface FloorSummaryBarProps {
  now: number;
  totalStations: number;
  activeCount: number;
  snookerTotal: number;
  snookerActive: number;
  ps5Total: number;
  ps5Active: number;
  overtimeCount: number;
  liveRunningRevenue: number;
  todayCollectedRevenue: number;
  todaySessionsCount: number;
  filter: FloorFilter;
  onFilterChange: (filter: FloorFilter) => void;
}

export function FloorSummaryBar({
  now,
  totalStations,
  activeCount,
  snookerTotal,
  snookerActive,
  ps5Total,
  ps5Active,
  overtimeCount,
  liveRunningRevenue,
  todayCollectedRevenue,
  todaySessionsCount,
  filter,
  onFilterChange,
}: FloorSummaryBarProps) {
  const availableCount = Math.max(0, totalStations - activeCount);

  const filterOptions: Array<{
    key: FloorFilter;
    label: string;
    shortLabel: string;
    count: number;
  }> = [
    { key: 'all', label: 'All', shortLabel: 'All', count: totalStations },
    { key: 'snooker', label: 'Snooker', shortLabel: 'Snooker', count: snookerTotal },
    { key: 'ps5', label: 'PS5', shortLabel: 'PS5', count: ps5Total },
    { key: 'active', label: 'Active Only', shortLabel: 'Active', count: activeCount },
    { key: 'available', label: 'Available', shortLabel: 'Free', count: availableCount },
  ];

  return (
    <section
      aria-label="Floor overview and filters"
      className="no-print bg-[#FFFFFF] border border-[#EAE8E3] rounded-xl shadow-[0_1px_2px_rgba(16,24,40,0.04)] overflow-hidden"
    >
      {/* Top KPI Grid: crisp 2x2 on portrait phones, 4-col on desktop */}
      <div className="grid grid-cols-2 lg:grid-cols-4">
        <div className="px-4 py-3.5 sm:px-5 sm:py-4 border-b lg:border-b-0 border-r border-[#EAE8E3] min-w-0">
          <p className="text-[11px] sm:text-xs font-medium text-[#64748B]">Current Time</p>
          <p className="mt-1 font-mono text-base sm:text-xl font-semibold text-[#18181B] tabular-nums tracking-tight truncate">
            {formatClockTimeWithSeconds(now)}
          </p>
          <p className="mt-0.5 text-[11px] sm:text-xs text-[#64748B] tabular-nums truncate">
            {formatDateShort(now)}
          </p>
        </div>

        <div className="px-4 py-3.5 sm:px-5 sm:py-4 border-b lg:border-b-0 lg:border-r border-[#EAE8E3] min-w-0">
          <p className="text-[11px] sm:text-xs font-medium text-[#64748B]">Active Floor</p>
          <p className="mt-1 font-mono text-base sm:text-xl font-semibold text-[#18181B] tabular-nums tracking-tight">
            {activeCount}
            <span className="text-xs sm:text-sm font-normal text-[#64748B]"> / {totalStations}</span>
          </p>
          <p className="mt-0.5 text-[11px] sm:text-xs text-[#64748B] tabular-nums truncate">
            <span className="text-[#15803D] font-medium">Snk {snookerActive}/{snookerTotal}</span>
            <span aria-hidden="true"> · </span>
            <span className="text-[#1D4ED8] font-medium">PS5 {ps5Active}/{ps5Total}</span>
            {overtimeCount > 0 && (
              <>
                <span aria-hidden="true"> · </span>
                <span className="text-[#DC2626] font-semibold">{overtimeCount} OT</span>
              </>
            )}
          </p>
        </div>

        <div className="px-4 py-3.5 sm:px-5 sm:py-4 border-r border-[#EAE8E3] min-w-0">
          <p className="text-[11px] sm:text-xs font-medium text-[#64748B]">Live Running Tab</p>
          <p className="mt-1 font-mono text-base sm:text-xl font-semibold text-[#18181B] tabular-nums tracking-tight truncate">
            {formatINR(liveRunningRevenue)}
          </p>
          <p className="mt-0.5 text-[11px] sm:text-xs text-[#64748B] truncate">
            Unbilled active
          </p>
        </div>

        <div className="px-4 py-3.5 sm:px-5 sm:py-4 min-w-0">
          <p className="text-[11px] sm:text-xs font-medium text-[#64748B]">Collected Today</p>
          <p className="mt-1 font-mono text-base sm:text-xl font-semibold text-[#15803D] tabular-nums tracking-tight truncate">
            {formatINR(todayCollectedRevenue)}
          </p>
          <p className="mt-0.5 text-[11px] sm:text-xs text-[#64748B] tabular-nums truncate">
            {todaySessionsCount} {todaySessionsCount === 1 ? 'bill' : 'bills'} settled
          </p>
        </div>
      </div>

      {/* Unified Filter Buttons Bar */}
      <div className="border-t border-[#EAE8E3] px-3 py-3 sm:px-5 bg-[#F9F8F6]/70 flex flex-col md:flex-row md:items-center md:justify-between gap-2.5">
        <div
          role="tablist"
          aria-label="Filter stations"
          className="flex flex-wrap items-center gap-2 w-full sm:w-auto"
        >
          {filterOptions.map((opt) => {
            const isSelected = filter === opt.key;
            return (
              <button
                key={opt.key}
                type="button"
                role="tab"
                aria-selected={isSelected}
                onClick={() => onFilterChange(opt.key)}
                className={`h-9 px-3 sm:px-3.5 text-xs font-medium rounded-lg border transition-all active:scale-[0.97] whitespace-nowrap tabular-nums inline-flex items-center justify-center shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#18181B] ${
                  isSelected
                    ? 'bg-[#18181B] text-[#FFFFFF] border-[#18181B] shadow-[0_1px_2px_rgba(16,24,40,0.08)]'
                    : 'bg-[#FFFFFF] text-[#64748B] border-[#EAE8E3] hover:text-[#18181B] hover:border-[#D6D3CC]'
                }`}
              >
                <span className="sm:hidden">
                  {opt.shortLabel} ({opt.count})
                </span>
                <span className="hidden sm:inline">
                  {opt.label} ({opt.count})
                </span>
              </button>
            );
          })}
        </div>

        <p className="text-xs text-[#64748B] hidden lg:block">
          Tap Start Session for open billing, or a duration button for prepaid timers.
        </p>
      </div>
    </section>
  );
}
