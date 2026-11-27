# Cue & Console Multi-Tenant POS — Firestore Security Specification

## 1. Data Invariants & Master Source of Truth
- **Master Tenant Root:** `/users/{userId}` is the Master Source of Truth for each gaming zone tenant.
- **Strict Tenant Isolation:** Every subcollection (`stations`, `canteen_items`, `active_sessions`, `transactions`) lives under `/users/{userId}` and stores `userId == userId == request.auth.uid`.
- **Master Gate:** Subcollection creates and updates verify the parent `/users/{userId}` document exists (using `exists()` or `existsAfter()` for atomic onboarding batches).
- **Verified Identity:** All reads and writes require `request.auth != null && request.auth.uid == userId && request.auth.token.email_verified == true`.
- **PII Isolation:** Owner `email` and customer `customerPhone` are strictly restricted to the owning tenant (`isVerifiedOwner(userId)`). Blanket `isSignedIn()` reads are forbidden.
- **Temporal Integrity:** `createdAt` must equal `request.time` on creation and is immutable forever; `updatedAt` must equal `request.time` on every create/update.
- **Terminal State Locking:** `transactions` are created with `status == 'completed'` and forbid all updates (`allow update: if false;`) to guarantee receipt immutability.

## 2. The "Dirty Dozen" Adversarial Payloads (Must Return PERMISSION_DENIED)
1. **Cross-Tenant Profile Read (PII Leak):** User B tries `get(/users/userA)` -> DENIED.
2. **Cross-Tenant Station List Scraping:** User B tries `list(/users/userA/stations)` -> DENIED.
3. **Identity Spoofing on Create:** User A tries creating `/users/userA/stations/st1` with `{ userId: "userB", ... }` -> DENIED.
4. **Unverified Email Write:** Unverified user (`email_verified: false`) tries creating `/users/userC` -> DENIED.
5. **Shadow / Ghost Field Injection (Profile):** User A updates `/users/userA` adding `{ isAdmin: true }` -> DENIED via `affectedKeys().hasOnly(...)` + `hasOnly(...)`.
6. **Shadow / Ghost Field Injection (Station):** User A creates `/users/userA/stations/st1` with `{ ghostFlag: 1 }` -> DENIED via strict `keys().hasOnly(...)`.
7. **ID Poisoning Attack:** User A writes `/users/userA/stations/bad$id..1500chars` -> DENIED via `isValidId(stationId)`.
8. **Backdated Timestamp Forgery:** User A creates `/users/userA/stations/st1` with a client-forged `createdAt` != `request.time` -> DENIED.
9. **Immortal Field Tampering:** User A updates `/users/userA/stations/st1` modifying `createdAt` or `userId` -> DENIED.
10. **Terminal Receipt Tampering:** User A attempts `update` on `/users/userA/transactions/tx1` to change `totalAmount` from `400` to `10` -> DENIED (`allow update: if false`).
11. **Array Exhaustion (Denial of Wallet):** User A creates `/users/userA/active_sessions/st1` with `segments.size() > 100` or non-map element -> DENIED.
12. **Value Poisoning on Allowed Key:** User A updates `/users/userA/stations/st1` setting `rate: -500` or `name: "A".repeat(200)` -> DENIED by `isValidStation(incoming())`.
