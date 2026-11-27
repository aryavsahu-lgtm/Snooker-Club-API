import { useMemo, useState } from 'react';
import { Download, Printer, Receipt, Search } from 'lucide-react';
import { CompletedTransaction, PaymentMethod, StationType } from '../types/pos';
import {
  exportTransactionsToCSV,
  formatClockTime,
  formatDateShort,
  formatDurationCompact,
  formatINR,
  getLocalDateKey,
} from '../utils/billing';

interface DailyLedgerViewProps {
  transactions: CompletedTransaction[];
  clubName: string;
  onViewReceipt: (tx: CompletedTransaction) => void;
  onGoToFloor: () => void;
}

type DateFilterMode = 'today' | 'yesterday' | 'all' | 'custom';

export function DailyLedgerView({
  transactions,
  clubName,
  onViewReceipt,
  onGoToFloor,
}: DailyLedgerViewProps) {
  const [dateMode, setDateMode] = useState<DateFilterMode>('today');
  const [customDate, setCustomDate] = useState<string>(() => getLocalDateKey(Date.now()));
  const [paymentFilter, setPaymentFilter] = useState<'all' | PaymentMethod>('all');
  const [stationTypeFilter, setStationTypeFilter] = useState<'all' | StationType>('all');
  const [searchQuery, setSearchQuery] = useState('');

  const todayKey = getLocalDateKey(Date.now());
  const yesterdayKey = getLocalDateKey(Date.now() - 86_400_000);

  const filteredTransactions = useMemo(() => {
    const query = searchQuery.trim().toLowerCase();

    return transactions.filter((tx) => {
      const txDateKey = getLocalDateKey(tx.completedAt);
      if (dateMode === 'today' && txDateKey !== todayKey) return false;
      if (dateMode === 'yesterday' && txDateKey !== yesterdayKey) return false;
      if (dateMode === 'custom' && customDate && txDateKey !== customDate) return false;

      if (paymentFilter !== 'all' && tx.paymentMethod !== paymentFilter) return false;
      if (stationTypeFilter !== 'all' && tx.stationType !== stationTypeFilter) return false;

      if (query) {
        const inReceipt = tx.receiptNumber.toLowerCase().includes(query);
        const inStation = tx.stationName.toLowerCase().includes(query);
        const inCustomer = tx.customerName.toLowerCase().includes(query);
        const inCanteen = tx.canteenOrders.some((o) => o.name.toLowerCase().includes(query));
        if (!inReceipt && !inStation && !inCustomer && !inCanteen) return false;
      }

      return true;
    });
  }, [
    transactions,
    dateMode,
    customDate,
    paymentFilter,
    stationTypeFilter,
    searchQuery,
    todayKey,
    yesterdayKey,
  ]);

  const totals = useMemo(() => {
    return filteredTransactions.reduce(
      (acc, tx) => {
        acc.revenue += tx.totalAmount;
        acc.time += tx.timeCharge;
        acc.canteen += tx.canteenCharge;
        acc.discount += tx.discountAmount;
        acc.byPayment[tx.paymentMethod] += tx.totalAmount;
        return acc;
      },
      {
        revenue: 0,
        time: 0,
        canteen: 0,
        discount: 0,
        byPayment: { cash: 0, upi: 0, card: 0 },
      },
    );
  }, [filteredTransactions]);

  return (
    <div className="no-print space-y-5 sm:space-y-6">
      {/* Page Title & Export Bar */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3 sm:gap-4">
        <div>
          <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-[#18181B]">
            Daily Ledger
          </h1>
          <p className="mt-0.5 text-xs sm:text-sm text-[#64748B]">
            Searchable transaction history, payment split, and CSV exports.
          </p>
        </div>

        <button
          type="button"
          disabled={filteredTransactions.length === 0}
          onClick={() => exportTransactionsToCSV(filteredTransactions, clubName)}
          className="w-full sm:w-auto h-10 inline-flex items-center justify-center gap-2 px-4 text-sm font-semibold text-[#FFFFFF] bg-[#18181B] hover:bg-[#27272A] disabled:opacity-45 disabled:cursor-not-allowed rounded-lg active:scale-[0.97] transition-all whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#18181B]"
        >
          <Download className="w-4 h-4 shrink-0" aria-hidden="true" />
          <span>Export CSV ({filteredTransactions.length})</span>
        </button>
      </div>

      {/* Revenue Summary Strip */}
      <section className="bg-[#FFFFFF] border border-[#EAE8E3] rounded-xl shadow-[0_1px_2px_rgba(16,24,40,0.04)] overflow-hidden">
        <div className="grid grid-cols-2 lg:grid-cols-4">
          <div className="px-4 py-3.5 sm:px-5 sm:py-4 border-b lg:border-b-0 border-r border-[#EAE8E3] min-w-0">
            <p className="text-[11px] sm:text-xs font-medium text-[#64748B]">Total Collected</p>
            <p className="mt-1 font-mono text-lg sm:text-2xl font-semibold text-[#18181B] tabular-nums truncate">
              {formatINR(totals.revenue)}
            </p>
            <p className="mt-0.5 text-[11px] sm:text-xs text-[#64748B] tabular-nums">
              {filteredTransactions.length} {filteredTransactions.length === 1 ? 'session' : 'sessions'}
            </p>
          </div>

          <div className="px-4 py-3.5 sm:px-5 sm:py-4 border-b lg:border-b-0 lg:border-r border-[#EAE8E3] min-w-0">
            <p className="text-[11px] sm:text-xs font-medium text-[#64748B]">Time / Canteen</p>
            <p className="mt-1 font-mono text-base sm:text-lg font-semibold text-[#18181B] tabular-nums truncate">
              {formatINR(totals.time)}
              <span className="text-xs sm:text-sm font-normal text-[#64748B]"> / {formatINR(totals.canteen)}</span>
            </p>
            <p className="mt-0.5 text-[11px] sm:text-xs text-[#64748B] tabular-nums truncate">
              {totals.discount > 0 ? `Discounts: ${formatINR(totals.discount)}` : 'No discounts'}
            </p>
          </div>

          <div className="px-4 py-3.5 sm:px-5 sm:py-4 border-r border-[#EAE8E3] min-w-0">
            <p className="text-[11px] sm:text-xs font-medium text-[#64748B]">UPI &amp; Card</p>
            <p className="mt-1 font-mono text-base sm:text-lg font-semibold text-[#1D4ED8] tabular-nums truncate">
              {formatINR(totals.byPayment.upi + totals.byPayment.card)}
            </p>
            <p className="mt-0.5 text-[11px] sm:text-xs text-[#64748B] tabular-nums truncate">
              UPI {formatINR(totals.byPayment.upi)} · Card {formatINR(totals.byPayment.card)}
            </p>
          </div>

          <div className="px-4 py-3.5 sm:px-5 sm:py-4 min-w-0">
            <p className="text-[11px] sm:text-xs font-medium text-[#64748B]">Cash Drawer</p>
            <p className="mt-1 font-mono text-base sm:text-lg font-semibold text-[#15803D] tabular-nums truncate">
              {formatINR(totals.byPayment.cash)}
            </p>
            <p className="mt-0.5 text-[11px] sm:text-xs text-[#64748B] truncate">Physical cash</p>
          </div>
        </div>
      </section>

      {/* Filter & Search Toolbar + Responsive List/Table */}
      <section className="bg-[#FFFFFF] border border-[#EAE8E3] rounded-xl shadow-[0_1px_2px_rgba(16,24,40,0.04)] overflow-hidden">
        <div className="p-3 sm:p-4 border-b border-[#EAE8E3] flex flex-col lg:flex-row lg:items-center justify-between gap-2.5 sm:gap-3 bg-[#F9F8F6]/70">
          {/* Unified Date & Category Filters */}
          <div className="flex flex-col sm:flex-row sm:flex-wrap sm:items-center gap-2">
            <div className="grid grid-cols-3 sm:inline-flex items-center gap-1.5 w-full sm:w-auto">
              {(
                [
                  { key: 'today', label: 'Today' },
                  { key: 'yesterday', label: 'Yesterday' },
                  { key: 'all', label: 'All Dates' },
                ] as const
              ).map((opt) => (
                <button
                  key={opt.key}
                  type="button"
                  onClick={() => setDateMode(opt.key)}
                  className={`h-9 px-3 text-xs font-medium rounded-lg border transition-all active:scale-[0.97] inline-flex items-center justify-center whitespace-nowrap ${
                    dateMode === opt.key
                      ? 'bg-[#18181B] text-[#FFFFFF] border-[#18181B]'
                      : 'bg-[#FFFFFF] text-[#64748B] border-[#EAE8E3] hover:text-[#18181B]'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>

            <div className="grid grid-cols-2 sm:flex sm:items-center gap-2">
              <input
                type="date"
                value={customDate}
                aria-label="Filter by specific date"
                onChange={(e) => {
                  setCustomDate(e.target.value);
                  setDateMode('custom');
                }}
                className={`col-span-2 sm:col-span-1 h-9 px-2.5 text-xs font-mono bg-[#FFFFFF] border rounded-lg text-[#18181B] focus:outline-none focus:ring-2 focus:ring-[#18181B] min-w-0 ${
                  dateMode === 'custom' ? 'border-[#18181B]' : 'border-[#EAE8E3]'
                }`}
              />

              <select
                aria-label="Filter by payment method"
                value={paymentFilter}
                onChange={(e) => setPaymentFilter(e.target.value as 'all' | PaymentMethod)}
                className="h-9 px-3 text-xs font-medium bg-[#FFFFFF] border border-[#EAE8E3] rounded-lg text-[#18181B] focus:outline-none focus:ring-2 focus:ring-[#18181B] min-w-0"
              >
                <option value="all">Payments</option>
                <option value="upi">UPI</option>
                <option value="cash">Cash</option>
                <option value="card">Card</option>
              </select>

              <select
                aria-label="Filter by station category"
                value={stationTypeFilter}
                onChange={(e) => setStationTypeFilter(e.target.value as 'all' | StationType)}
                className="h-9 px-3 text-xs font-medium bg-[#FFFFFF] border border-[#EAE8E3] rounded-lg text-[#18181B] focus:outline-none focus:ring-2 focus:ring-[#18181B] min-w-0"
              >
                <option value="all">Stations</option>
                <option value="snooker">Snooker</option>
                <option value="ps5">PS5</option>
              </select>
            </div>
          </div>

          {/* Search Input */}
          <div className="relative w-full lg:w-72">
            <Search
              className="w-4 h-4 text-[#94A3B8] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
              aria-hidden="true"
            />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search receipt #, player, station..."
              className="w-full h-9 pl-9 pr-3 text-sm bg-[#FFFFFF] border border-[#EAE8E3] rounded-lg text-[#18181B] placeholder:text-[#94A3B8] focus:outline-none focus:ring-2 focus:ring-[#18181B] focus:border-transparent"
            />
          </div>
        </div>

        {/* Empty State or Dual Responsive Ledger */}
        {filteredTransactions.length === 0 ? (
          <div className="py-14 px-6 text-center">
            <Receipt className="w-8 h-8 text-[#94A3B8] mx-auto mb-3" aria-hidden="true" />
            <p className="text-sm font-semibold text-[#18181B]">No settled bills found</p>
            <p className="mt-1 text-xs text-[#64748B] max-w-sm mx-auto">
              {transactions.length === 0
                ? 'Complete a session from the Floor view and it will appear here automatically.'
                : 'Try switching the date filter to All Dates or clearing your search query.'}
            </p>
            <div className="mt-4 flex flex-wrap items-center justify-center gap-2">
              {dateMode !== 'all' && transactions.length > 0 && (
                <button
                  type="button"
                  onClick={() => {
                    setDateMode('all');
                    setPaymentFilter('all');
                    setStationTypeFilter('all');
                    setSearchQuery('');
                  }}
                  className="h-10 px-4 text-xs font-medium text-[#18181B] bg-[#FFFFFF] border border-[#EAE8E3] rounded-lg hover:bg-[#F9F8F6] active:scale-[0.97] transition-all inline-flex items-center justify-center whitespace-nowrap"
                >
                  Show All Dates
                </button>
              )}
              <button
                type="button"
                onClick={onGoToFloor}
                className="h-10 px-5 text-xs font-semibold text-[#FFFFFF] bg-[#18181B] rounded-lg hover:bg-[#27272A] active:scale-[0.97] transition-all inline-flex items-center justify-center whitespace-nowrap"
              >
                Go to Floor
              </button>
            </div>
          </div>
        ) : (
          <>
            {/* Portrait Mobile Vertical Ledger List */}
            <ul className="md:hidden divide-y divide-[#EAE8E3]">
              {filteredTransactions.map((tx) => (
                <li key={tx.id} className="p-4 space-y-2.5">
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-[#18181B] truncate">
                        {tx.stationName}
                      </p>
                      <p className="text-xs text-[#64748B] tabular-nums truncate">
                        <span
                          className={
                            tx.stationType === 'snooker'
                              ? 'text-[#15803D] font-medium'
                              : 'text-[#1D4ED8] font-medium'
                          }
                        >
                          {tx.stationType === 'snooker' ? 'Snooker' : 'PS5'}
                        </span>
                        <span aria-hidden="true"> · </span>
                        <span className="font-mono">{tx.receiptNumber}</span>
                        {tx.customerName && (
                          <>
                            <span aria-hidden="true"> · </span>
                            <span>{tx.customerName}</span>
                          </>
                        )}
                      </p>
                    </div>

                    <div className="text-right shrink-0">
                      <p className="font-mono text-base font-semibold text-[#18181B] tabular-nums">
                        {formatINR(tx.totalAmount)}
                      </p>
                      <p className="text-[11px] font-semibold text-[#64748B] uppercase">
                        {tx.paymentMethod}
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center justify-between gap-2 text-xs text-[#64748B] pt-1">
                    <div className="font-mono tabular-nums space-y-0.5 min-w-0">
                      <p className="truncate">
                        {formatClockTime(tx.startedAt)} → {formatClockTime(tx.endedAt)} ({formatDurationCompact(tx.activeDurationMs)})
                      </p>
                      <p className="text-[11px] truncate">
                        Time {formatINR(tx.timeCharge)}
                        {tx.canteenCharge > 0 ? ` · Canteen ${formatINR(tx.canteenCharge)}` : ''}
                        {tx.discountAmount > 0 ? ` · −${formatINR(tx.discountAmount)}` : ''}
                      </p>
                    </div>

                    <button
                      type="button"
                      onClick={() => onViewReceipt(tx)}
                      className="h-9 px-3 text-xs font-medium text-[#18181B] bg-[#F9F8F6] border border-[#EAE8E3] rounded-lg hover:bg-[#F3F1EC] active:scale-[0.97] transition-all inline-flex items-center justify-center gap-1.5 shrink-0 whitespace-nowrap"
                    >
                      <Printer className="w-3.5 h-3.5 text-[#64748B] shrink-0" aria-hidden="true" />
                      <span>Receipt</span>
                    </button>
                  </div>
                </li>
              ))}
            </ul>

            {/* Desktop High-Density Data Table */}
            <div className="hidden md:block overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-[#EAE8E3] text-[11px] font-semibold text-[#64748B] bg-[#FFFFFF]">
                    <th className="py-3 pl-5 pr-3 whitespace-nowrap">Receipt</th>
                    <th className="py-3 px-3 whitespace-nowrap">Station</th>
                    <th className="py-3 px-3 whitespace-nowrap">Player</th>
                    <th className="py-3 px-3 whitespace-nowrap">Window</th>
                    <th className="py-3 px-3 whitespace-nowrap">Duration</th>
                    <th className="py-3 px-3 text-right whitespace-nowrap">Time</th>
                    <th className="py-3 px-3 text-right whitespace-nowrap">Canteen</th>
                    <th className="py-3 px-3 text-right whitespace-nowrap">Total</th>
                    <th className="py-3 px-3 whitespace-nowrap">Mode</th>
                    <th className="py-3 pl-3 pr-5 text-right whitespace-nowrap">Receipt</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#F3F1EC] text-xs">
                  {filteredTransactions.map((tx) => (
                    <tr
                      key={tx.id}
                      className="hover:bg-[#F9F8F6] transition-colors"
                    >
                      <td className="py-3 pl-5 pr-3 font-mono font-medium text-[#18181B] whitespace-nowrap tabular-nums">
                        <div>{tx.receiptNumber}</div>
                        <div className="text-[11px] font-sans font-normal text-[#64748B]">
                          {formatDateShort(tx.completedAt)}
                        </div>
                      </td>
                      <td className="py-3 px-3 whitespace-nowrap">
                        <div className="font-medium text-[#18181B]">{tx.stationName}</div>
                        <div
                          className={`text-[11px] font-medium ${
                            tx.stationType === 'snooker' ? 'text-[#15803D]' : 'text-[#1D4ED8]'
                          }`}
                        >
                          {tx.stationType === 'snooker' ? 'Snooker' : 'PlayStation 5'}
                        </div>
                      </td>
                      <td className="py-3 px-3 text-[#3F3F46] whitespace-nowrap max-w-[140px] truncate">
                        {tx.customerName || 'Walk-in'}
                      </td>
                      <td className="py-3 px-3 font-mono text-[#3F3F46] whitespace-nowrap tabular-nums">
                        {formatClockTime(tx.startedAt)} → {formatClockTime(tx.endedAt)}
                      </td>
                      <td className="py-3 px-3 font-mono text-[#3F3F46] whitespace-nowrap tabular-nums">
                        {formatDurationCompact(tx.activeDurationMs)}
                      </td>
                      <td className="py-3 px-3 text-right font-mono text-[#3F3F46] whitespace-nowrap tabular-nums">
                        {formatINR(tx.timeCharge)}
                      </td>
                      <td className="py-3 px-3 text-right font-mono text-[#3F3F46] whitespace-nowrap tabular-nums">
                        {tx.canteenCharge > 0 ? formatINR(tx.canteenCharge) : '—'}
                      </td>
                      <td className="py-3 px-3 text-right font-mono font-semibold text-[#18181B] whitespace-nowrap tabular-nums">
                        {formatINR(tx.totalAmount)}
                        {tx.discountAmount > 0 && (
                          <div className="text-[10px] font-normal text-[#15803D]">
                            −{formatINR(tx.discountAmount)} off
                          </div>
                        )}
                      </td>
                      <td className="py-3 px-3 font-medium text-[#3F3F46] uppercase whitespace-nowrap">
                        {tx.paymentMethod}
                      </td>
                      <td className="py-3 pl-3 pr-5 text-right whitespace-nowrap">
                        <button
                          type="button"
                          onClick={() => onViewReceipt(tx)}
                          className="h-8 inline-flex items-center justify-center gap-1.5 px-3 text-xs font-medium text-[#3F3F46] bg-[#FFFFFF] border border-[#EAE8E3] rounded-lg hover:bg-[#F9F8F6] hover:text-[#18181B] active:scale-[0.97] transition-all whitespace-nowrap"
                        >
                          <Printer className="w-3.5 h-3.5 text-[#64748B] shrink-0" aria-hidden="true" />
                          <span>View</span>
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </>
        )}
      </section>
    </div>
  );
}
