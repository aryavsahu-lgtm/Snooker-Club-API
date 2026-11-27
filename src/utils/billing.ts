import {
  ActiveSession,
  BillingUnit,
  CompletedTransaction,
  Ps5Mode,
  Ps5TierRates,
  RoundingIncrement,
  SegmentChargeSummary,
  Station,
} from '../types/pos';

export const PS5_TIERS: ReadonlyArray<{ key: Ps5Mode; label: string; fullLabel: string }> = [
  { key: '1p', label: '1P', fullLabel: '1 Controller' },
  { key: '2p', label: '2P', fullLabel: '2 Controllers' },
  { key: '3p', label: '3P', fullLabel: '3 Controllers' },
  { key: '4p', label: '4P', fullLabel: '4 Controllers' },
];

export interface LiveSessionMetrics {
  activeDurationMs: number;
  pausedDurationMs: number;
  remainingMs: number | null;
  overtimeMs: number;
  isPrepaid: boolean;
  isExpiringSoon: boolean;
  isOvertime: boolean;
  displayEndTime: number;
  endTimeLabel: 'Live End' | 'Target End' | 'Paused At' | 'Overtime';
  progressPercent: number | null;
  currentRate: number;
  currentBillingUnit: BillingUnit;
  segmentBreakdown: SegmentChargeSummary[];
  rawTimeCharge: number;
  timeCharge: number;
  canteenCharge: number;
  totalCharge: number;
  canteenCount: number;
}

export function normalizePs5Mode(mode?: string | null): Ps5Mode {
  if (mode === '1p' || mode === '2p' || mode === '3p' || mode === '4p') {
    return mode;
  }
  if (mode === '3-4') return '3p';
  return '1p';
}

export function getPs5TierRates(station: Station): Ps5TierRates {
  if (station.ps5Rates) {
    return {
      '1p': station.ps5Rates['1p'],
      '2p': station.ps5Rates['2p'],
      '3p': station.ps5Rates['3p'],
      '4p': station.ps5Rates['4p'],
    };
  }
  const base = station.rate;
  const multi = station.multiplayerRate ?? Math.round(base * 1.5);
  return {
    '1p': base,
    '2p': base,
    '3p': multi,
    '4p': multi,
  };
}

export function getStationBillingUnit(station: Station): BillingUnit {
  return station.billingUnit ?? (station.type === 'snooker' ? 'minute' : 'hour');
}

export function getStationRate(station: Station, ps5Mode: Ps5Mode = '1p'): number {
  if (station.type === 'ps5') {
    const rates = getPs5TierRates(station);
    return rates[normalizePs5Mode(ps5Mode)];
  }
  return station.rate;
}

export function getSegmentLabel(station: Station, ps5Mode: Ps5Mode): string {
  if (station.type === 'ps5') {
    const normalized = normalizePs5Mode(ps5Mode);
    const tier = PS5_TIERS.find((t) => t.key === normalized);
    return `PS5 · ${tier?.label ?? '1P'} (${tier?.fullLabel ?? '1 Controller'})`;
  }
  return station.subtitle ? `Snooker · ${station.subtitle}` : 'Snooker Table';
}

export function formatRateINR(rate: number, unit: BillingUnit): string {
  const formattedNumber = Number.isInteger(rate)
    ? rate.toLocaleString('en-IN')
    : rate.toLocaleString('en-IN', { minimumFractionDigits: 0, maximumFractionDigits: 2 });
  return `₹${formattedNumber}/${unit === 'minute' ? 'min' : 'hr'}`;
}

export function roundINR(amount: number, increment: RoundingIncrement = 1): number {
  if (amount <= 0) return 0;
  if (increment <= 1) return Math.round(amount);
  return Math.round(amount / increment) * increment;
}

export function computeSessionMetrics(
  session: ActiveSession,
  nowMs: number,
  roundingIncrement: RoundingIncrement = 1,
): LiveSessionMetrics {
  const effectiveNow = session.status === 'paused' && session.pausedAt ? session.pausedAt : nowMs;
  const currentPausedMs =
    session.status === 'paused' && session.pausedAt
      ? session.totalPausedMs + Math.max(0, nowMs - session.pausedAt)
      : session.totalPausedMs;

  let activeDurationMs = 0;
  let rawTimeCharge = 0;

  // Group identical station + rate + billing unit segments cleanly for receipt readability
  const grouped = new Map<string, SegmentChargeSummary>();

  for (const seg of session.segments) {
    const segEnd = seg.endedAt ?? effectiveNow;
    const durationMs = Math.max(0, segEnd - seg.startedAt);
    activeDurationMs += durationMs;

    const unitDivisor = seg.billingUnit === 'minute' ? 60_000 : 3_600_000;
    const segCost = (durationMs / unitDivisor) * seg.rate;
    rawTimeCharge += segCost;

    const key = `${seg.stationName}__${seg.label}__${seg.rate}__${seg.billingUnit}`;
    const existing = grouped.get(key);
    if (existing) {
      existing.durationMs += durationMs;
      existing.amount += segCost;
    } else {
      grouped.set(key, {
        label: seg.label,
        stationName: seg.stationName,
        rate: seg.rate,
        billingUnit: seg.billingUnit,
        durationMs,
        amount: segCost,
      });
    }
  }

  const segmentBreakdown: SegmentChargeSummary[] = Array.from(grouped.values()).map((item) => ({
    ...item,
    amount: Math.round(item.amount * 100) / 100,
  }));

  const lastSegment = session.segments[session.segments.length - 1];
  const currentRate = lastSegment ? lastSegment.rate : 0;
  const currentBillingUnit: BillingUnit = lastSegment ? lastSegment.billingUnit : 'hour';

  const isPrepaid = session.durationLimitMinutes !== null;
  let remainingMs: number | null = null;
  let overtimeMs = 0;
  let isExpiringSoon = false;
  let isOvertime = false;
  let displayEndTime = effectiveNow;
  let endTimeLabel: LiveSessionMetrics['endTimeLabel'] = 'Live End';
  let progressPercent: number | null = null;

  if (isPrepaid && session.durationLimitMinutes !== null) {
    const limitMs = session.durationLimitMinutes * 60_000;
    const diff = limitMs - activeDurationMs;
    if (diff >= 0) {
      remainingMs = diff;
      isExpiringSoon = diff <= 5 * 60_000; // <= 5 mins remaining
      displayEndTime = session.startedAt + currentPausedMs + limitMs;
      endTimeLabel = session.status === 'paused' ? 'Paused At' : 'Target End';
    } else {
      remainingMs = 0;
      overtimeMs = Math.abs(diff);
      isOvertime = true;
      displayEndTime = effectiveNow;
      endTimeLabel = session.status === 'paused' ? 'Paused At' : 'Overtime';
    }
    progressPercent = Math.min(100, Math.round((activeDurationMs / limitMs) * 100));
  } else {
    if (session.status === 'paused' && session.pausedAt) {
      displayEndTime = session.pausedAt;
      endTimeLabel = 'Paused At';
    } else {
      displayEndTime = nowMs;
      endTimeLabel = 'Live End';
    }
  }

  const timeCharge = roundINR(rawTimeCharge, roundingIncrement);
  const canteenCharge = session.canteenOrders.reduce(
    (sum, item) => sum + item.unitPrice * item.quantity,
    0,
  );
  const canteenCount = session.canteenOrders.reduce((sum, item) => sum + item.quantity, 0);
  const totalCharge = timeCharge + canteenCharge;

  return {
    activeDurationMs,
    pausedDurationMs: currentPausedMs,
    remainingMs,
    overtimeMs,
    isPrepaid,
    isExpiringSoon,
    isOvertime,
    displayEndTime,
    endTimeLabel,
    progressPercent,
    currentRate,
    currentBillingUnit,
    segmentBreakdown,
    rawTimeCharge,
    timeCharge,
    canteenCharge,
    totalCharge,
    canteenCount,
  };
}

export function formatClockTime(timestamp: number): string {
  return new Date(timestamp).toLocaleTimeString('en-IN', {
    hour: '2-digit',
    minute: '2-digit',
    hour12: true,
  });
}

export function formatClockTimeWithSeconds(timestamp: number): string {
  return new Date(timestamp).toLocaleTimeString('en-IN', {
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: true,
  });
}

export function formatDateShort(timestamp: number): string {
  return new Date(timestamp).toLocaleDateString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
}

export function formatDurationHMS(ms: number): string {
  const totalSeconds = Math.max(0, Math.floor(ms / 1000));
  const hours = Math.floor(totalSeconds / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = totalSeconds % 60;
  return [hours, minutes, seconds].map((v) => String(v).padStart(2, '0')).join(':');
}

export function formatDurationCompact(ms: number): string {
  const totalMinutes = Math.max(1, Math.round(ms / 60_000));
  const hours = Math.floor(totalMinutes / 60);
  const mins = totalMinutes % 60;
  if (hours === 0) return `${mins}m`;
  if (mins === 0) return `${hours}h`;
  return `${hours}h ${mins}m`;
}

export function formatDurationMinutesAndSeconds(ms: number): string {
  const totalSeconds = Math.max(0, Math.floor(ms / 1000));
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = totalSeconds % 60;
  if (minutes === 0) return `${seconds}s`;
  if (seconds === 0) return `${minutes} min`;
  return `${minutes}m ${seconds}s`;
}

export function formatINR(amount: number): string {
  const rounded = Math.round(amount);
  return `₹${rounded.toLocaleString('en-IN')}`;
}

export function getLocalDateKey(timestamp: number): string {
  const d = new Date(timestamp);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function escapeCsvCell(value: string | number): string {
  const str = String(value);
  if (/[",\n\r]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

export function exportTransactionsToCSV(
  transactions: CompletedTransaction[],
  clubName: string,
): void {
  const headers = [
    'Receipt No',
    'Date',
    'Station',
    'Category',
    'Customer',
    'Start Time',
    'End Time',
    'Active Duration',
    'Time Charge (INR)',
    'Canteen Items',
    'Canteen Charge (INR)',
    'Discount (INR)',
    'Total Paid (INR)',
    'Payment Method',
  ];

  const rows = transactions.map((tx) => {
    const canteenSummary = tx.canteenOrders
      .map((item) => `${item.quantity}x ${item.name}`)
      .join('; ');
    return [
      tx.receiptNumber,
      formatDateShort(tx.completedAt),
      tx.stationName,
      tx.stationType === 'snooker' ? 'Snooker' : 'PlayStation 5',
      tx.customerName || 'Walk-in',
      formatClockTime(tx.startedAt),
      formatClockTime(tx.endedAt),
      formatDurationHMS(tx.activeDurationMs),
      tx.timeCharge,
      canteenSummary || 'None',
      tx.canteenCharge,
      tx.discountAmount,
      tx.totalAmount,
      tx.paymentMethod.toUpperCase(),
    ].map(escapeCsvCell);
  });

  const csvContent = [headers.map(escapeCsvCell).join(','), ...rows.map((r) => r.join(','))].join(
    '\n',
  );

  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  const safeSlug = clubName.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'pos';
  link.href = url;
  link.download = `${safeSlug}-ledger-${getLocalDateKey(Date.now())}.csv`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}
