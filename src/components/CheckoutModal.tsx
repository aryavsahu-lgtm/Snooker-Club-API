import { useEffect, useState } from 'react';
import {
  Banknote,
  Check,
  CreditCard,
  Printer,
  Smartphone,
  X,
} from 'lucide-react';
import {
  ActiveSession,
  ClubSettings,
  CompletedTransaction,
  PaymentMethod,
  Station,
} from '../types/pos';
import {
  computeSessionMetrics,
  formatClockTime,
  formatDateShort,
  formatDurationCompact,
  formatDurationHMS,
  formatDurationMinutesAndSeconds,
  formatINR,
  formatRateINR,
} from '../utils/billing';

interface LiveCheckoutProps {
  mode: 'checkout';
  station: Station;
  session: ActiveSession;
  frozenAt: number;
  settings: ClubSettings;
  onClose: () => void;
  onConfirm: (params: {
    stationId: string;
    frozenAt: number;
    discountType: 'flat' | 'percent';
    discountValue: number;
    paymentMethod: PaymentMethod;
    customerName: string;
  }) => void;
}

interface ReprintProps {
  mode: 'reprint';
  transaction: CompletedTransaction;
  settings: ClubSettings;
  onClose: () => void;
}

type CheckoutModalProps = LiveCheckoutProps | ReprintProps;

export function CheckoutModal(props: CheckoutModalProps) {
  const { settings, onClose } = props;

  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>(
    props.mode === 'reprint' ? props.transaction.paymentMethod : 'upi',
  );
  const [discountType, setDiscountType] = useState<'flat' | 'percent'>(
    props.mode === 'reprint' ? props.transaction.discountType : 'flat',
  );
  const [discountInput, setDiscountInput] = useState<string>(
    props.mode === 'reprint' && props.transaction.discountValue > 0
      ? String(props.transaction.discountValue)
      : '',
  );
  const [customerName, setCustomerName] = useState<string>(
    props.mode === 'reprint'
      ? props.transaction.customerName
      : props.session.customerName,
  );

  useEffect(() => {
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [onClose]);

  const isReprint = props.mode === 'reprint';

  const liveMetrics =
    props.mode === 'checkout'
      ? computeSessionMetrics(props.session, props.frozenAt, settings.roundingIncrement)
      : null;

  const receiptNumber = isReprint
    ? props.transaction.receiptNumber
    : `CC-${settings.nextReceiptSeq}`;
  const stationName = isReprint ? props.transaction.stationName : props.station.name;
  const stationType = isReprint ? props.transaction.stationType : props.station.type;
  const startedAt = isReprint ? props.transaction.startedAt : props.session.startedAt;
  const endedAt = isReprint ? props.transaction.endedAt : props.frozenAt;
  const activeDurationMs = isReprint
    ? props.transaction.activeDurationMs
    : liveMetrics!.activeDurationMs;
  const pausedDurationMs = isReprint
    ? props.transaction.pausedDurationMs
    : liveMetrics!.pausedDurationMs;
  const segmentBreakdown = isReprint
    ? props.transaction.segmentBreakdown
    : liveMetrics!.segmentBreakdown;
  const timeCharge = isReprint ? props.transaction.timeCharge : liveMetrics!.timeCharge;
  const canteenOrders = isReprint
    ? props.transaction.canteenOrders
    : props.session.canteenOrders;
  const canteenCharge = isReprint
    ? props.transaction.canteenCharge
    : liveMetrics!.canteenCharge;

  const subtotal = timeCharge + canteenCharge;
  const parsedDiscount = Math.max(0, Number(discountInput) || 0);
  const discountAmount = isReprint
    ? props.transaction.discountAmount
    : discountType === 'percent'
      ? Math.round((subtotal * Math.min(100, parsedDiscount)) / 100)
      : Math.min(subtotal, Math.round(parsedDiscount));
  const finalTotal = isReprint
    ? props.transaction.totalAmount
    : Math.max(0, subtotal - discountAmount);

  const handlePrint = () => {
    window.print();
  };

  const handleComplete = () => {
    if (props.mode !== 'checkout') return;
    props.onConfirm({
      stationId: props.station.id,
      frozenAt: props.frozenAt,
      discountType,
      discountValue: parsedDiscount,
      paymentMethod,
      customerName,
    });
  };

  const paymentOptions: Array<{
    key: PaymentMethod;
    label: string;
    Icon: typeof Banknote;
  }> = [
    { key: 'upi', label: 'UPI', Icon: Smartphone },
    { key: 'cash', label: 'Cash', Icon: Banknote },
    { key: 'card', label: 'Card', Icon: CreditCard },
  ];

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="checkout-drawer-title"
      className="print-modal-shell fixed inset-0 z-50 flex justify-end bg-[#18181B]/20 backdrop-blur-[2px]"
    >
      {/* Backdrop click to close */}
      <div className="no-print fixed inset-0" onClick={onClose} aria-hidden="true" />

      {/* 400px Right-Hand Slide-Over Checkout & Receipt Drawer */}
      <aside className="print-modal-shell drawer-slide-in relative z-10 w-full sm:w-[400px] sm:max-w-[400px] bg-[#F9F8F6] sm:border-l border-[#EAE8E3] h-full flex flex-col shadow-2xl">
        {/* Drawer Header */}
        <div className="no-print px-5 py-4 bg-[#FFFFFF] border-b border-[#EAE8E3] flex items-center justify-between gap-3 shrink-0">
          <div className="min-w-0">
            <h2 id="checkout-drawer-title" className="text-base font-semibold text-[#18181B] truncate">
              {isReprint ? `Receipt ${receiptNumber}` : `Checkout · ${stationName}`}
            </h2>
            <p className="text-xs text-[#64748B] tabular-nums truncate">
              {isReprint
                ? `Settled on ${formatDateShort(props.transaction.completedAt)}`
                : `Frozen at ${formatClockTime(endedAt)} · Ready to settle`}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close checkout drawer"
            className="h-9 w-9 inline-flex items-center justify-center text-[#64748B] hover:text-[#18181B] hover:bg-[#F9F8F6] rounded-lg active:scale-[0.97] transition-all shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Scrollable Content: Printable Itemized Receipt + Settlement Controls */}
        <div className="print-modal-shell flex-1 overflow-y-auto p-5 space-y-5">
          {/* Printable Itemized Receipt Card */}
          <div className="print-only-receipt p-5 bg-[#FFFFFF] border border-[#EAE8E3] rounded-xl shadow-[0_1px_2px_rgba(16,24,40,0.04)]">
            <div className="text-center pb-3.5 border-b border-dashed border-[#D6D3CC]">
              <p className="text-base font-bold tracking-tight text-[#18181B]">
                {settings.clubName}
              </p>
              {settings.clubSubtitle && (
                <p className="text-xs text-[#64748B] mt-0.5">{settings.clubSubtitle}</p>
              )}
              <p className="mt-1.5 font-mono text-xs text-[#3F3F46] tabular-nums">
                {receiptNumber} · {formatDateShort(endedAt)}
              </p>
            </div>

            {/* Session Metadata */}
            <dl className="py-3 border-b border-dashed border-[#D6D3CC] space-y-1.5 text-xs">
              <div className="flex justify-between gap-3">
                <dt className="text-[#64748B]">Station</dt>
                <dd className="font-medium text-[#18181B] text-right">
                  {stationName} ({stationType === 'snooker' ? 'Snooker' : 'PS5'})
                </dd>
              </div>
              {customerName.trim() && (
                <div className="flex justify-between gap-3">
                  <dt className="text-[#64748B]">Player</dt>
                  <dd className="font-medium text-[#18181B] text-right">{customerName.trim()}</dd>
                </div>
              )}
              <div className="flex justify-between gap-3">
                <dt className="text-[#64748B]">Session</dt>
                <dd className="font-mono text-[#18181B] tabular-nums text-right">
                  {formatClockTime(startedAt)} → {formatClockTime(endedAt)}
                </dd>
              </div>
              <div className="flex justify-between gap-3">
                <dt className="text-[#64748B]">Duration</dt>
                <dd className="font-mono text-[#18181B] tabular-nums text-right">
                  {formatDurationHMS(activeDurationMs)}
                  {pausedDurationMs >= 1000 && (
                    <span className="text-[#64748B]">
                      {' '}
                      (Paused {formatDurationCompact(pausedDurationMs)})
                    </span>
                  )}
                </dd>
              </div>
            </dl>

            {/* Time Billing Line Items */}
            <div className="py-3 border-b border-dashed border-[#D6D3CC]">
              <p className="text-[11px] font-semibold text-[#64748B] mb-2">Table / Console Time</p>
              <div className="space-y-1.5 text-xs">
                {segmentBreakdown.map((seg, idx) => (
                  <div key={`${seg.label}-${idx}`} className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <p className="font-medium text-[#18181B]">{seg.label}</p>
                      <p className="text-[#64748B] font-mono tabular-nums">
                        {seg.billingUnit === 'minute'
                          ? formatDurationMinutesAndSeconds(seg.durationMs)
                          : formatDurationCompact(seg.durationMs)}{' '}
                        @ {formatRateINR(seg.rate, seg.billingUnit)}
                      </p>
                    </div>
                    <span className="font-mono font-medium text-[#18181B] tabular-nums shrink-0">
                      {formatINR(seg.amount)}
                    </span>
                  </div>
                ))}
                {segmentBreakdown.length > 1 && (
                  <div className="pt-1 flex justify-between text-xs font-medium text-[#3F3F46]">
                    <span>Rounded Time Total</span>
                    <span className="font-mono tabular-nums">{formatINR(timeCharge)}</span>
                  </div>
                )}
              </div>
            </div>

            {/* Canteen Line Items */}
            {canteenOrders.length > 0 && (
              <div className="py-3 border-b border-dashed border-[#D6D3CC]">
                <p className="text-[11px] font-semibold text-[#64748B] mb-2">Canteen &amp; Add-ons</p>
                <div className="space-y-1.5 text-xs">
                  {canteenOrders.map((item) => (
                    <div key={item.itemId} className="flex items-center justify-between gap-3">
                      <span className="text-[#18181B] tabular-nums">
                        {item.quantity} × {item.name}{' '}
                        <span className="text-[#64748B] font-mono">
                          ({formatINR(item.unitPrice)})
                        </span>
                      </span>
                      <span className="font-mono font-medium text-[#18181B] tabular-nums shrink-0">
                        {formatINR(item.unitPrice * item.quantity)}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Totals Block */}
            <div className="pt-3 space-y-1.5 text-xs">
              <div className="flex justify-between text-[#64748B]">
                <span>Subtotal</span>
                <span className="font-mono tabular-nums">{formatINR(subtotal)}</span>
              </div>
              {discountAmount > 0 && (
                <div className="flex justify-between text-[#15803D]">
                  <span>
                    Discount
                    {!isReprint && discountType === 'percent' && parsedDiscount > 0
                      ? ` (${parsedDiscount}%)`
                      : ''}
                    {isReprint &&
                    props.transaction.discountType === 'percent' &&
                    props.transaction.discountValue > 0
                      ? ` (${props.transaction.discountValue}%)`
                      : ''}
                  </span>
                  <span className="font-mono tabular-nums">−{formatINR(discountAmount)}</span>
                </div>
              )}
              <div className="pt-2 mt-2 border-t border-[#EAE8E3] flex items-baseline justify-between">
                <span className="text-sm font-semibold text-[#18181B]">Total Payable</span>
                <span className="font-mono text-[24px] font-semibold text-[#18181B] tabular-nums">
                  {formatINR(finalTotal)}
                </span>
              </div>
              <div className="flex justify-between text-[11px] text-[#64748B] pt-1">
                <span>Payment Mode</span>
                <span className="font-semibold text-[#18181B] uppercase">{paymentMethod}</span>
              </div>
            </div>

            {settings.receiptFooter && (
              <p className="mt-4 pt-3 border-t border-dashed border-[#D6D3CC] text-center text-[11px] text-[#64748B]">
                {settings.receiptFooter}
              </p>
            )}
          </div>

          {/* Payment & Discount Controls (Live Checkout Only) */}
          {!isReprint && (
            <div className="no-print space-y-4">
              {/* Payment Method */}
              <div>
                <label className="block text-xs font-semibold text-[#3F3F46] mb-2">
                  Payment Method
                </label>
                <div className="grid grid-cols-3 gap-2">
                  {paymentOptions.map(({ key, label, Icon }) => {
                    const active = paymentMethod === key;
                    return (
                      <button
                        key={key}
                        type="button"
                        onClick={() => setPaymentMethod(key)}
                        className={`h-[52px] px-2 rounded-lg border text-xs font-semibold flex flex-col items-center justify-center gap-1 transition-all active:scale-[0.97] whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#18181B] ${
                          active
                            ? 'bg-[#18181B] border-[#18181B] text-[#FFFFFF]'
                            : 'bg-[#FFFFFF] border-[#EAE8E3] text-[#64748B] hover:text-[#18181B] hover:border-[#D6D3CC]'
                        }`}
                      >
                        <Icon className="w-4 h-4 shrink-0" aria-hidden="true" />
                        <span>{label}</span>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Optional Discount */}
              <div>
                <div className="flex items-center justify-between mb-2">
                  <label htmlFor="checkout-discount" className="text-xs font-semibold text-[#3F3F46]">
                    Optional Discount
                  </label>
                  <div className="inline-flex bg-[#EAE8E3]/70 rounded-lg p-0.5 text-[11px]">
                    <button
                      type="button"
                      onClick={() => setDiscountType('flat')}
                      className={`h-7 px-2.5 rounded-md font-medium transition-all active:scale-[0.97] inline-flex items-center justify-center whitespace-nowrap ${
                        discountType === 'flat'
                          ? 'bg-[#FFFFFF] text-[#18181B] shadow-2xs'
                          : 'text-[#64748B]'
                      }`}
                    >
                      ₹ Flat
                    </button>
                    <button
                      type="button"
                      onClick={() => setDiscountType('percent')}
                      className={`h-7 px-2.5 rounded-md font-medium transition-all active:scale-[0.97] inline-flex items-center justify-center whitespace-nowrap ${
                        discountType === 'percent'
                          ? 'bg-[#FFFFFF] text-[#18181B] shadow-2xs'
                          : 'text-[#64748B]'
                      }`}
                    >
                      % Off
                    </button>
                  </div>
                </div>
                <div className="relative">
                  <span className="absolute left-3 top-1/2 -translate-y-1/2 text-xs font-mono text-[#64748B]">
                    {discountType === 'flat' ? '₹' : '%'}
                  </span>
                  <input
                    id="checkout-discount"
                    type="number"
                    min="0"
                    max={discountType === 'percent' ? 100 : subtotal}
                    value={discountInput}
                    onChange={(e) => setDiscountInput(e.target.value)}
                    placeholder="0"
                    className="w-full h-10 pl-7 pr-3 text-sm font-mono tabular-nums bg-[#FFFFFF] border border-[#EAE8E3] rounded-lg text-[#18181B] focus:outline-none focus:ring-2 focus:ring-[#18181B] focus:border-transparent"
                  />
                </div>
                <div className="mt-2 flex items-center gap-1.5 flex-wrap">
                  {(discountType === 'flat' ? [10, 20, 50] : [5, 10, 15]).map((val) => (
                    <button
                      key={val}
                      type="button"
                      onClick={() => setDiscountInput(String(val))}
                      className="h-8 px-3 text-xs font-mono font-medium text-[#3F3F46] bg-[#FFFFFF] border border-[#EAE8E3] rounded-lg hover:bg-[#F3F1EC] active:scale-[0.97] transition-all inline-flex items-center justify-center tabular-nums whitespace-nowrap"
                    >
                      {discountType === 'flat' ? `₹${val}` : `${val}%`}
                    </button>
                  ))}
                  {discountInput && (
                    <button
                      type="button"
                      onClick={() => setDiscountInput('')}
                      className="h-8 px-2.5 text-xs font-medium text-[#64748B] hover:text-[#18181B] bg-[#F9F8F6] border border-[#EAE8E3] rounded-lg active:scale-[0.97] transition-all inline-flex items-center justify-center whitespace-nowrap"
                    >
                      Clear
                    </button>
                  )}
                </div>
              </div>

              {/* Customer Name */}
              <div>
                <label htmlFor="checkout-customer" className="block text-xs font-semibold text-[#3F3F46] mb-1.5">
                  Customer Name (Optional)
                </label>
                <input
                  id="checkout-customer"
                  type="text"
                  value={customerName}
                  onChange={(e) => setCustomerName(e.target.value)}
                  placeholder="Walk-in player"
                  className="w-full h-10 px-3 text-sm bg-[#FFFFFF] border border-[#EAE8E3] rounded-lg text-[#18181B] placeholder:text-[#94A3B8] focus:outline-none focus:ring-2 focus:ring-[#18181B] focus:border-transparent"
                />
              </div>
            </div>
          )}
        </div>

        {/* Sticky Drawer Footer Actions */}
        <div className="no-print px-5 py-4 bg-[#FFFFFF] border-t border-[#EAE8E3] space-y-2 shrink-0">
          {!isReprint ? (
            <>
              <button
                type="button"
                onClick={handleComplete}
                className="w-full h-11 px-4 text-sm font-semibold text-[#FFFFFF] bg-[#18181B] hover:bg-[#27272A] active:scale-[0.97] rounded-lg transition-all inline-flex items-center justify-center gap-2 whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:ring-[#18181B]"
              >
                <Check className="w-4 h-4 shrink-0" aria-hidden="true" />
                <span>Confirm &amp; Settle {formatINR(finalTotal)}</span>
              </button>

              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={handlePrint}
                  className="h-10 px-3 text-xs font-medium text-[#18181B] bg-[#F9F8F6] border border-[#EAE8E3] hover:bg-[#F3F1EC] rounded-lg active:scale-[0.97] transition-all inline-flex items-center justify-center gap-1.5 whitespace-nowrap"
                >
                  <Printer className="w-3.5 h-3.5 text-[#64748B] shrink-0" aria-hidden="true" />
                  <span>Print Receipt</span>
                </button>
                <button
                  type="button"
                  onClick={onClose}
                  className="h-10 px-3 text-xs font-medium text-[#64748B] bg-[#FFFFFF] border border-[#EAE8E3] hover:text-[#18181B] hover:bg-[#F9F8F6] rounded-lg active:scale-[0.97] transition-all inline-flex items-center justify-center whitespace-nowrap"
                >
                  Back to Floor
                </button>
              </div>
            </>
          ) : (
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={onClose}
                className="h-10 px-4 text-xs font-medium text-[#3F3F46] bg-[#FFFFFF] border border-[#EAE8E3] hover:bg-[#F9F8F6] rounded-lg active:scale-[0.97] transition-all inline-flex items-center justify-center whitespace-nowrap"
              >
                Close
              </button>
              <button
                type="button"
                onClick={handlePrint}
                className="h-10 px-4 text-xs font-semibold text-[#FFFFFF] bg-[#18181B] hover:bg-[#27272A] rounded-lg active:scale-[0.97] transition-all inline-flex items-center justify-center gap-1.5 whitespace-nowrap"
              >
                <Printer className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                <span>Print Receipt</span>
              </button>
            </div>
          )}
        </div>
      </aside>
    </div>
  );
}
