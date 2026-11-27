import { useEffect } from 'react';
import { Minus, Plus, X } from 'lucide-react';
import { ActiveSession, CanteenItem, Station } from '../types/pos';
import { formatINR } from '../utils/billing';

interface CanteenDrawerProps {
  station: Station | null;
  session: ActiveSession | undefined;
  canteenMenu: CanteenItem[];
  onClose: () => void;
  onAddCanteenItem: (stationId: string, item: CanteenItem) => void;
  onUpdateCanteenQty: (stationId: string, itemId: string, delta: number) => void;
}

export function CanteenDrawer({
  station,
  session,
  canteenMenu,
  onClose,
  onAddCanteenItem,
  onUpdateCanteenQty,
}: CanteenDrawerProps) {
  useEffect(() => {
    if (!station) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [station, onClose]);

  if (!station || !session) return null;

  const drinks = canteenMenu.filter((item) => item.category === 'drinks');
  const snacks = canteenMenu.filter((item) => item.category === 'snacks');
  const canteenTotal = session.canteenOrders.reduce(
    (sum, item) => sum + item.unitPrice * item.quantity,
    0,
  );
  const totalItems = session.canteenOrders.reduce((sum, item) => sum + item.quantity, 0);

  const renderCategory = (title: string, items: CanteenItem[]) => {
    if (items.length === 0) return null;
    return (
      <div className="space-y-2.5">
        <h3 className="text-xs font-semibold text-[#64748B]">{title}</h3>
        <div className="divide-y divide-[#EAE8E3] border border-[#EAE8E3] rounded-xl bg-[#FFFFFF] overflow-hidden">
          {items.map((item) => {
            const qty = session.canteenOrders.find((o) => o.itemId === item.id)?.quantity ?? 0;
            return (
              <div
                key={item.id}
                className="px-4 py-3 flex items-center justify-between gap-3"
              >
                <div className="min-w-0">
                  <p className="text-sm font-medium text-[#18181B] truncate">{item.name}</p>
                  <p className="text-xs font-mono text-[#64748B] tabular-nums">
                    {formatINR(item.price)}
                  </p>
                </div>

                {qty > 0 ? (
                  <div className="inline-flex items-center border border-[#EAE8E3] rounded-lg bg-[#F9F8F6] overflow-hidden shrink-0">
                    <button
                      type="button"
                      onClick={() => onUpdateCanteenQty(station.id, item.id, -1)}
                      aria-label={`Remove one ${item.name}`}
                      className="h-9 w-9 inline-flex items-center justify-center text-[#64748B] hover:text-[#18181B] hover:bg-[#EAE8E3]/60 active:scale-[0.97] transition-all"
                    >
                      <Minus className="w-3.5 h-3.5" />
                    </button>
                    <span
                      key={qty}
                      className="animate-badge-pop min-w-[28px] text-center font-mono text-xs font-semibold text-[#18181B] tabular-nums"
                    >
                      {qty}
                    </span>
                    <button
                      type="button"
                      onClick={() => onAddCanteenItem(station.id, item)}
                      aria-label={`Add one ${item.name}`}
                      className="h-9 w-9 inline-flex items-center justify-center text-[#18181B] hover:bg-[#EAE8E3]/60 active:scale-[0.97] transition-all"
                    >
                      <Plus className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={() => onAddCanteenItem(station.id, item)}
                    className="h-9 px-3.5 text-xs font-semibold text-[#18181B] bg-[#F9F8F6] border border-[#EAE8E3] hover:bg-[#18181B] hover:text-[#FFFFFF] hover:border-[#18181B] rounded-lg transition-all inline-flex items-center justify-center gap-1 shrink-0 active:scale-[0.97] whitespace-nowrap"
                  >
                    <Plus className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                    <span>Add</span>
                  </button>
                )}
              </div>
            );
          })}
        </div>
      </div>
    );
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="canteen-drawer-title"
      className="no-print fixed inset-0 z-50 flex justify-end bg-[#18181B]/20 backdrop-blur-[2px]"
    >
      <div className="fixed inset-0" onClick={onClose} aria-hidden="true" />

      <aside className="drawer-slide-in relative z-10 w-full sm:w-[400px] sm:max-w-[400px] bg-[#F9F8F6] sm:border-l border-[#EAE8E3] h-full flex flex-col shadow-2xl">
        {/* Header */}
        <div className="px-5 py-4 bg-[#FFFFFF] border-b border-[#EAE8E3] flex items-center justify-between gap-3 shrink-0">
          <div className="min-w-0">
            <h2 id="canteen-drawer-title" className="text-base font-semibold text-[#18181B] truncate">
              Canteen · {station.name}
            </h2>
            <p className="text-xs text-[#64748B] tabular-nums truncate">
              {totalItems > 0
                ? `${totalItems} ${totalItems === 1 ? 'item' : 'items'} added · ${formatINR(canteenTotal)}`
                : 'Tap any snack or drink to add to tab'}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close canteen menu"
            className="h-9 w-9 inline-flex items-center justify-center text-[#64748B] hover:text-[#18181B] hover:bg-[#F9F8F6] rounded-lg active:scale-[0.97] transition-all shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Menu List */}
        <div className="flex-1 overflow-y-auto p-5 space-y-5">
          {renderCategory('Beverages & Drinks', drinks)}
          {renderCategory('Snacks & Quick Bites', snacks)}
        </div>

        {/* Sticky Done Footer */}
        <div className="px-5 py-4 bg-[#FFFFFF] border-t border-[#EAE8E3] flex items-center justify-between gap-3 shrink-0">
          <div>
            <p className="text-[11px] text-[#64748B]">Canteen Subtotal</p>
            <p className="font-mono text-lg font-semibold text-[#18181B] tabular-nums">
              {formatINR(canteenTotal)}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="h-10 px-5 text-sm font-semibold text-[#FFFFFF] bg-[#18181B] hover:bg-[#27272A] rounded-lg transition-all active:scale-[0.97] inline-flex items-center justify-center whitespace-nowrap"
          >
            Done
          </button>
        </div>
      </aside>
    </div>
  );
}
