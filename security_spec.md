# FITA AI Security Specification

## Data Invariants
1. All user workspace data lives under `/users/{userId}` and is strictly scoped to the verified Google-authenticated owner (`request.auth.uid == userId && request.auth.token.email_verified == true`), except verified owner-admin subscription fulfillment (`request.auth.token.email == 'saadlalat444@gmail.com' && request.auth.token.email_verified == true`).
2. `UserProfile.uid`, `Conversation.ownerId`, `ChatMessage.ownerId`, and `PaymentOrder.ownerId` must remain immutable after creation.
3. Buyers can NEVER self-activate `UserProfile.plan = 'pro'` via Firestore; buyers can only create profiles with `plan == 'free'` or downgrade back to `'free'`. Only the verified owner-admin (`isAdmin()`) may activate `plan == 'pro'` in Firestore after verifying real payment receipt.
4. `PaymentOrder` documents under `/paymentOrders/{orderId}` (serving as the Admin Inbox) may only be created by the authenticated buyer with `status == 'pending'`, valid `transactionRef` (`3..80` chars), and optional bounded `screenshotProofId` (`<= 128` chars, safe filename pattern) — raw image bytes are stored server-side behind auth checks, never as base64 in Firestore. Only `isAdmin()` may transition a `'pending'` order to `'verified'` or `'failed'`, and all `PaymentOrder` documents are immutable once `'verified'` or `'failed'` and never deletable.
5. The owner's JazzCash settlement number stays strictly inside server `process.env.OWNER_SETTLEMENT_JAZZCASH` and is never exposed in client code, API JSON, or Firestore documents.
6. Every `ChatMessage` must reference an existing parent `Conversation` document (`exists(...)`) with matching `conversationId` and `ownerId`.
7. All `createdAt` and `updatedAt` timestamps must match `request.time`.
8. No client may list all `/users` documents, inject unwhitelisted fields, exceed string/array bounds, or pass invalid IDs.

## Dirty Dozen Adversarial Payloads (All Must Fail with PERMISSION_DENIED)
1. Unauthenticated read/write to `/users/uid1/conversations/conv1` or `/paymentOrders/order1`.
2. Unverified email token (`email_verified: false`) writing to `/users/uid1` or `/paymentOrders/order1`.
3. Buyer self-upgrading `/users/uid1` to `plan: 'pro'` on create or update without admin verification.
4. Buyer creating `/paymentOrders/order1` with `status: 'verified'` directly.
5. Buyer updating `/paymentOrders/order1` from `'pending'` to `'verified'`.
6. Cross-user read/write (`uid2` reading `/users/uid1/conversations/conv1` or `/paymentOrders/order_of_uid1`).
7. Identity spoofing (`uid1` creating `/paymentOrders/order1` with `ownerId: 'uid2'`).
8. Shadow field injection (`uid1` creating `/users/uid1` with extra `isAdmin: true`).
9. ID poisoning (`uid1` creating `/users/uid1/conversations/bad$id!@#` or >128 chars).
10. Timestamp forgery (`createdAt` set to past/future client timestamp instead of `request.time`).
11. Immortal field mutation (`uid1` updating `createdAt` or `ownerId` or `isAdmin()` modifying `transactionRef`).
12. Blanket user scraping (`uid1` listing `/users`).
