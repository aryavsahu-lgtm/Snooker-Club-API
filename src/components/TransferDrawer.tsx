import { useEffect } from 'react';
import { ArrowRight, ArrowRightLeft, X } from 'lucide-react';
import { ActiveSession, RoundingIncrement, Station } from '../types/pos';
import {
  computeSessionMetrics,
  formatDurationHMS,
  formatINR,
  formatRateINR,
  getStationBillingUnit,
} from '../utils/billing';

interface TransferDrawerProps {
  sourceStation: Station | null;
  session: ActiveSession | undefined;
  now: number;
  roundingIncrement: RoundingIncrement;
  availableStations: Station[];
  onClose: () => void;
  onConfirmTransfer: (fromStationId: string, toStationId: string) => void;
}

export function TransferDrawer({
  sourceStation,
  session,
  now,
  roundingIncrement,
  availableStations,
  onClose,
  onConfirmTransfer,
}: TransferDrawerProps) {
  useEffect(() => {
    if (!sourceStation) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [sourceStation, onClose]);

  if (!sourceStation || !session) return null;

  const metrics = computeSessionMetrics(session, now, roundingIncrement);
  const targets = availableStations.filter((s) => s.id !== sourceStation.id);
  const sameType = targets.filter((s) => s.type === sourceStation.type);
  const otherType = targets.filter((s) => s.type !== sourceStation.type);

  const renderGroup = (title: string, list: Station[]) => {
    if (list.length === 0) return null;
    return (
      <div className="space-y-2">
        <h3 className="text-xs font-semibold text-[#64748B]">{title}</h3>
        <div className="divide-y divide-[#EAE8E3] border border-[#EAE8E3] rounded-xl bg-[#FFFFFF] shadow-[0_1px_2px_rgba(16,24,40,0.04)] overflow-hidden">
          {list.map((target) => (
            <button
              key={target.id}
              type="button"
              onClick={() => onConfirmTransfer(sourceStation.id, target.id)}
              className="w-full px-4 py-3.5 text-left flex items-center justify-between gap-3 hover:bg-[#F9F8F6] active:scale-[0.98] transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[#18181B]"
            >
              <div className="min-w-0">
                <p className="text-sm font-semibold text-[#18181B] truncate">{target.name}</p>
                <p className="mt-0.5 text-xs text-[#64748B] tabular-nums truncate">
                  <span
                    className={
                      target.type === 'snooker'
                        ? 'text-[#15803D] font-medium'
                        : 'text-[#1D4ED8] font-medium'
                    }
                  >
                    {target.type === 'snooker' ? 'Snooker' : 'PlayStation 5'}
                  </span>
                  <span aria-hidden="true"> · </span>
                  <span className="font-mono">
                    {formatRateINR(target.rate, getStationBillingUnit(target))}
                  </span>
                </p>
              </div>

              <span className="h-8 inline-flex items-center justify-center gap-1 px-3 text-xs font-semibold text-[#18181B] bg-[#F9F8F6] border border-[#EAE8E3] rounded-lg shrink-0 whitespace-nowrap">
                <span>Move</span>
                <ArrowRight className="w-3.5 h-3.5 text-[#64748B] shrink-0" aria-hidden="true" />
              </span>
            </button>
          ))}
        </div>
      </div>
    );
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="transfer-drawer-title"
      className="no-print fixed inset-0 z-50 flex justify-end bg-[#18181B]/20 backdrop-blur-[2px]"
    >
      <div className="fixed inset-0" onClick={onClose} aria-hidden="true" />

      <aside className="drawer-slide-in relative z-10 w-full sm:w-[400px] sm:max-w-[400px] bg-[#F9F8F6] sm:border-l border-[#EAE8E3] h-full flex flex-col shadow-2xl">
        {/* Header */}
        <div className="px-5 py-4 bg-[#FFFFFF] border-b border-[#EAE8E3] flex items-center justify-between gap-3 shrink-0">
          <div className="min-w-0">
            <h2 id="transfer-drawer-title" className="text-base font-semibold text-[#18181B] truncate">
              Transfer · {sourceStation.name}
            </h2>
            <p className="text-xs text-[#64748B] truncate">
              Elapsed time &amp; canteen items move automatically.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close transfer drawer"
            className="h-9 w-9 inline-flex items-center justify-center text-[#64748B] hover:text-[#18181B] hover:bg-[#F9F8F6] rounded-lg transition-all shrink-0 active:scale-[0.97]"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-5 space-y-5">
          {/* Active Session Summary */}
          <div className="p-4 bg-[#FFFFFF] border border-[#EAE8E3] rounded-xl shadow-[0_1px_2px_rgba(16,24,40,0.04)] flex items-center justify-between gap-3">
            <div className="min-w-0">
              <p className="text-xs text-[#64748B]">Current Session</p>
              <p className="mt-0.5 text-sm font-semibold text-[#18181B] truncate">
                {sourceStation.name}
                {session.customerName ? ` · ${session.customerName}` : ''}
              </p>
              <p className="mt-1 font-mono text-xs text-[#64748B] tabular-nums">
                {formatDurationHMS(metrics.activeDurationMs)}
                {metrics.canteenCount > 0 ? ` · ${metrics.canteenCount} canteen items` : ''}
              </p>
            </div>
            <div className="text-right shrink-0">
              <p className="text-[11px] text-[#64748B]">Tab</p>
              <p className="font-mono text-lg font-semibold text-[#18181B] tabular-nums">
                {formatINR(metrics.totalCharge)}
              </p>
            </div>
          </div>

          {targets.length === 0 ? (
            <div className="p-8 bg-[#FFFFFF] border border-[#EAE8E3] rounded-xl text-center">
              <ArrowRightLeft className="w-7 h-7 text-[#94A3B8] mx-auto mb-2.5" aria-hidden="true" />
              <p className="text-sm font-semibold text-[#18181B]">No free stations available</p>
              <p className="mt-1 text-xs text-[#64748B]">
                All other tables and PS5 setups are currently occupied.
              </p>
            </div>
          ) : (
            <>
              {renderGroup(
                sourceStation.type === 'snooker'
                  ? 'Available Snooker Tables'
                  : 'Available PlayStation 5 Setups',
                sameType,
              )}
              {renderGroup(
                sourceStation.type === 'snooker'
                  ? 'Available PlayStation 5 Setups'
                  : 'Available Snooker Tables',
                otherType,
              )}
            </>
          )}
        </div>

        {/* Footer */}
        <div className="px-5 py-4 bg-[#FFFFFF] border-t border-[#EAE8E3] shrink-0">
          <button
            type="button"
            onClick={onClose}
            className="w-full h-10 px-4 text-xs font-medium text-[#3F3F46] bg-[#F9F8F6] border border-[#EAE8E3] hover:bg-[#F3F1EC] rounded-lg transition-all active:scale-[0.97] inline-flex items-center justify-center whitespace-nowrap"
          >
            Cancel
          </button>
        </div>
      </aside>
    </div>
  );
}
