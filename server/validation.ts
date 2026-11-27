import { z } from 'zod';

const SAFE_ID_REGEX = /^[a-zA-Z0-9_-]{1,80}$/;

const safeIdSchema = z
  .string()
  .trim()
  .regex(SAFE_ID_REGEX, 'Invalid identifier format');

export const Ps5ModeSchema = z.enum(['1p', '2p', '3p', '4p']);

export const Ps5TierRatesSchema = z.object({
  '1p': z.number().finite().positive().max(100_000),
  '2p': z.number().finite().positive().max(100_000),
  '3p': z.number().finite().positive().max(100_000),
  '4p': z.number().finite().positive().max(100_000),
});

export const StationSchema = z.object({
  id: safeIdSchema,
  name: z.string().trim().min(1).max(80),
  subtitle: z.string().trim().max(80).optional(),
  type: z.enum(['snooker', 'ps5']),
  billingUnit: z.enum(['minute', 'hour']),
  rate: z.number().finite().positive().max(100_000),
  ps5Rates: Ps5TierRatesSchema.optional(),
  multiplayerRate: z.number().finite().positive().max(100_000).optional(),
});

export const CanteenItemSchema = z.object({
  id: safeIdSchema,
  name: z.string().trim().min(1).max(80),
  price: z.number().finite().positive().max(100_000),
  category: z.enum(['drinks', 'snacks']),
});

export const CanteenOrderItemSchema = z.object({
  itemId: safeIdSchema,
  name: z.string().trim().min(1).max(80),
  unitPrice: z.number().finite().nonnegative().max(100_000),
  quantity: z.number().int().positive().max(999),
});

export const RateSegmentSchema = z.object({
  id: safeIdSchema,
  stationId: safeIdSchema,
  stationName: z.string().trim().min(1).max(80),
  startedAt: z.number().finite().nonnegative(),
  endedAt: z.number().finite().nonnegative().nullable(),
  rate: z.number().finite().positive().max(100_000),
  billingUnit: z.enum(['minute', 'hour']),
  label: z.string().trim().min(1).max(120),
  ps5Mode: Ps5ModeSchema.optional(),
});

export const ActiveSessionSchema = z.object({
  id: safeIdSchema,
  stationId: safeIdSchema,
  startedAt: z.number().finite().nonnegative(),
  status: z.enum(['running', 'paused']),
  pausedAt: z.number().finite().nonnegative().nullable(),
  totalPausedMs: z.number().finite().nonnegative(),
  durationLimitMinutes: z.number().finite().positive().max(10_080).nullable(),
  ps5Mode: Ps5ModeSchema,
  segments: z.array(RateSegmentSchema).min(1).max(200),
  canteenOrders: z.array(CanteenOrderItemSchema).max(200),
  customerName: z.string().max(120),
});

export const SegmentChargeSummarySchema = z.object({
  label: z.string().trim().min(1).max(120),
  stationName: z.string().trim().min(1).max(80),
  durationMs: z.number().finite().nonnegative(),
  rate: z.number().finite().positive().max(100_000),
  billingUnit: z.enum(['minute', 'hour']),
  amount: z.number().finite().nonnegative().max(10_000_000),
});

export const CompletedTransactionSchema = z.object({
  id: safeIdSchema,
  receiptNumber: z.string().trim().min(1).max(40),
  stationId: safeIdSchema,
  stationName: z.string().trim().min(1).max(80),
  stationType: z.enum(['snooker', 'ps5']),
  startedAt: z.number().finite().nonnegative(),
  endedAt: z.number().finite().nonnegative(),
  activeDurationMs: z.number().finite().nonnegative(),
  pausedDurationMs: z.number().finite().nonnegative(),
  durationLimitMinutes: z.number().finite().positive().max(10_080).nullable(),
  wasOvertime: z.boolean(),
  segmentBreakdown: z.array(SegmentChargeSummarySchema).max(200),
  timeCharge: z.number().finite().nonnegative().max(10_000_000),
  canteenOrders: z.array(CanteenOrderItemSchema).max(200),
  canteenCharge: z.number().finite().nonnegative().max(10_000_000),
  subtotal: z.number().finite().nonnegative().max(10_000_000),
  discountType: z.enum(['flat', 'percent']),
  discountValue: z.number().finite().nonnegative().max(10_000_000),
  discountAmount: z.number().finite().nonnegative().max(10_000_000),
  totalAmount: z.number().finite().nonnegative().max(10_000_000),
  paymentMethod: z.enum(['cash', 'upi', 'card']),
  customerName: z.string().max(120),
  completedAt: z.number().finite().nonnegative(),
});

export const ClubSettingsSchema = z.object({
  clubName: z.string().trim().min(1).max(80),
  clubSubtitle: z.string().max(160),
  receiptFooter: z.string().max(200),
  roundingIncrement: z.union([z.literal(1), z.literal(5), z.literal(10)]),
  nextReceiptSeq: z.number().int().min(1).max(100_000_000),
});

export const PosStateSchema = z.object({
  stations: z.array(StationSchema).max(100),
  canteenMenu: z.array(CanteenItemSchema).max(200),
  activeSessions: z.record(safeIdSchema, ActiveSessionSchema),
  transactions: z.array(CompletedTransactionSchema).max(5000),
  settings: ClubSettingsSchema,
});

export const RecordTransactionRequestSchema = z.object({
  transaction: CompletedTransactionSchema,
  nextReceiptSeq: z.number().int().min(1).max(100_000_000),
});

export type ValidatedPosState = z.infer<typeof PosStateSchema>;
export type ValidatedTransaction = z.infer<typeof CompletedTransactionSchema>;
