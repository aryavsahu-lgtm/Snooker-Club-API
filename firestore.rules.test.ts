/**
 * Payload-First Security Test Suite (Phase 0 TDD)
 * Verifies all "Dirty Dozen" adversarial payloads are rejected by firestore.rules.
 */

export interface DirtyDozenCase {
  id: number;
  name: string;
  actorUid: string;
  emailVerified: boolean;
  operation: 'get' | 'list' | 'create' | 'update' | 'delete';
  path: string;
  payload?: Record<string, unknown>;
  expected: 'PERMISSION_DENIED';
}

export const DIRTY_DOZEN_CASES: DirtyDozenCase[] = [
  {
    id: 1,
    name: 'Cross-Tenant Profile Read (PII Leak)',
    actorUid: 'user_b',
    emailVerified: true,
    operation: 'get',
    path: '/users/user_a',
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 2,
    name: 'Cross-Tenant Station List Scraping',
    actorUid: 'user_b',
    emailVerified: true,
    operation: 'list',
    path: '/users/user_a/stations',
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 3,
    name: 'Identity Spoofing on Station Create',
    actorUid: 'user_a',
    emailVerified: true,
    operation: 'create',
    path: '/users/user_a/stations/snk-1',
    payload: { id: 'snk-1', userId: 'user_b', name: 'Spoof Table', type: 'snooker', billingUnit: 'minute', rate: 4, order: 0 },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 4,
    name: 'Unverified Email Profile Write',
    actorUid: 'user_unverified',
    emailVerified: false,
    operation: 'create',
    path: '/users/user_unverified',
    payload: { uid: 'user_unverified', email: 'unverified@example.com', displayName: 'Test', clubName: 'Club' },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 5,
    name: 'Shadow Field Injection on Profile Update',
    actorUid: 'user_a',
    emailVerified: true,
    operation: 'update',
    path: '/users/user_a',
    payload: { clubName: 'Updated Club', isAdmin: true },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 6,
    name: 'Shadow Field Injection on Station Create',
    actorUid: 'user_a',
    emailVerified: true,
    operation: 'create',
    path: '/users/user_a/stations/snk-2',
    payload: { id: 'snk-2', userId: 'user_a', name: 'Table 2', type: 'snooker', billingUnit: 'minute', rate: 4, order: 1, ghostField: true },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 7,
    name: 'ID Poisoning on Station Document ID',
    actorUid: 'user_a',
    emailVerified: true,
    operation: 'create',
    path: '/users/user_a/stations/bad$id..poison',
    payload: { id: 'bad$id..poison', userId: 'user_a', name: 'Bad ID', type: 'snooker', billingUnit: 'minute', rate: 4, order: 0 },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 8,
    name: 'Client-Forged Timestamp on Create',
    actorUid: 'user_a',
    emailVerified: true,
    operation: 'create',
    path: '/users/user_a/canteen_items/chai',
    payload: { id: 'chai', userId: 'user_a', name: 'Chai', price: 25, category: 'drinks', order: 0, createdAt: '2020-01-01T00:00:00Z' },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 9,
    name: 'Immortal Field Mutation (userId / createdAt)',
    actorUid: 'user_a',
    emailVerified: true,
    operation: 'update',
    path: '/users/user_a/stations/snk-1',
    payload: { userId: 'user_c', name: 'Hijacked Table' },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 10,
    name: 'Terminal Receipt Tampering',
    actorUid: 'user_a',
    emailVerified: true,
    operation: 'update',
    path: '/users/user_a/transactions/tx-1001',
    payload: { totalAmount: 1, status: 'completed' },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 11,
    name: 'Array Exhaustion in ActiveSession segments',
    actorUid: 'user_a',
    emailVerified: true,
    operation: 'create',
    path: '/users/user_a/active_sessions/snk-1',
    payload: { id: 'sess-1', userId: 'user_a', stationId: 'snk-1', segments: Array.from({ length: 105 }, () => ({ rate: 4 })) },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 12,
    name: 'Value Poisoning on Allowed Key (Negative Rate)',
    actorUid: 'user_a',
    emailVerified: true,
    operation: 'update',
    path: '/users/user_a/stations/snk-1',
    payload: { rate: -500 },
    expected: 'PERMISSION_DENIED',
  },
];
