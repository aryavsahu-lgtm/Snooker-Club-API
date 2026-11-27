export type StationType = 'snooker' | 'ps5';

export type BillingUnit = 'minute' | 'hour';

export type Ps5Mode = '1p' | '2p' | '3p' | '4p';

export interface Ps5TierRates {
  '1p': number;
  '2p': number;
  '3p': number;
  '4p': number;
}

export type SessionStatus = 'running' | 'paused';

export type PaymentMethod = 'cash' | 'upi' | 'card';

export type RoundingIncrement = 1 | 5 | 10;

export interface Station {
  id: string;
  name: string;
  subtitle?: string;
  type: StationType;
  /** 'minute' for Snooker tables, 'hour' for PlayStation 5 setups */
  billingUnit: BillingUnit;
  /** Standard rate in INR per billingUnit (₹/min for Snooker, ₹/hr for PS5 1P base) */
  rate: number;
  /** Individual hourly rates for PS5 1P, 2P, 3P, and 4P controller tiers */
  ps5Rates?: Ps5TierRates;
  /** Legacy fallback rate (migrated into ps5Rates automatically) */
  multiplayerRate?: number;
}

export interface CanteenItem {
  id: string;
  name: string;
  price: number;
  category: 'drinks' | 'snacks';
}

export interface SessionCanteenOrder {
  itemId: string;
  name: string;
  unitPrice: number;
  quantity: number;
}

export interface RateSegment {
  id: string;
  stationId: string;
  stationName: string;
  startedAt: number; // epoch ms
  endedAt: number | null; // null while currently running
  rate: number;
  billingUnit: BillingUnit;
  label: string;
  ps5Mode?: Ps5Mode;
}

export interface ActiveSession {
  id: string;
  stationId: string;
  startedAt: number;
  status: SessionStatus;
  pausedAt: number | null;
  totalPausedMs: number;
  /** null for Open Time, or duration in minutes (e.g., 30, 60, 120) for Prepaid */
  durationLimitMinutes: number | null;
  ps5Mode: Ps5Mode;
  segments: RateSegment[];
  canteenOrders: SessionCanteenOrder[];
  customerName: string;
}

export interface SegmentChargeSummary {
  label: string;
  stationName: string;
  rate: number;
  billingUnit: BillingUnit;
  durationMs: number;
  amount: number;
}

export interface CompletedTransaction {
  id: string;
  receiptNumber: string;
  stationId: string;
  stationName: string;
  stationType: StationType;
  startedAt: number;
  endedAt: number;
  activeDurationMs: number;
  pausedDurationMs: number;
  durationLimitMinutes: number | null;
  wasOvertime: boolean;
  segmentBreakdown: SegmentChargeSummary[];
  timeCharge: number;
  canteenOrders: SessionCanteenOrder[];
  canteenCharge: number;
  subtotal: number;
  discountType: 'flat' | 'percent';
  discountValue: number;
  discountAmount: number;
  totalAmount: number;
  paymentMethod: PaymentMethod;
  customerName: string;
  completedAt: number;
}

export interface ClubSettings {
  clubName: string;
  clubSubtitle: string;
  receiptFooter: string;
  roundingIncrement: RoundingIncrement;
  nextReceiptSeq: number;
}

export type FloorFilter = 'all' | 'snooker' | 'ps5' | 'active' | 'available';

export type ActiveNavView = 'floor' | 'ledger';
