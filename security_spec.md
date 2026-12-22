# ALPHANOVA AI Firestore Security Specification

## 1. Data Invariants
1. **Identity Integrity**: Every document in `/users/{userId}` must have `uid == userId == request.auth.uid` on creation, and `uid`, `email`, and `createdAt` remain immutable forever.
2. **No Self-Assigned Founder Privileges**: Non-founder accounts cannot create `/users/{userId}` with `role: 'founder'` or `status: 'suspended'`, and cannot modify `role` or `status` on update.
3. **PII Isolation**: `/users/{userId}` contains user emails and names; `get` is strictly limited to `isOwner(userId)` or `isFounder()`, and `list` is strictly restricted to `isFounder()`. Ordinary users never see other users.
4. **Verified Founder Bootstrapping**: `isFounder()` checks `request.auth.token.email_verified == true` alongside either the verified founder email (`alfanmudi02@gmail.com`) or `/admins/{request.auth.uid}`. Unverified tokens are always rejected.
5. **Immutable Audit Logs**: `/aiEvents` and `/securityEvents` cannot be updated or deleted once created.
6. **Temporal Integrity**: Creation and update timestamps (`createdAt`, `updatedAt`, `lastActiveAt`) must equal `request.time`.

## 2. The "Dirty Dozen" Attack Payloads (All Must Return `PERMISSION_DENIED`)
1. **Unauthenticated read of `/users`**: `request.auth == null` attempting `get` or `list` on `/users`.
2. **Ordinary user listing `/users`**: Signed-in user `uid: "user1"` attempting `list` on `/users`.
3. **Ordinary user reading another user's PII**: `uid: "user1"` attempting `get` on `/users/user2`.
4. **Role escalation on create**: `uid: "user1"` attempting `create` on `/users/user1` with `{ role: "founder" }`.
5. **Status bypass on create**: `uid: "user1"` attempting `create` on `/users/user1` with `{ status: "suspended" }`.
6. **Shadow field injection on update**: `uid: "user1"` attempting `update` on `/users/user1` adding `{ isVerifiedAdmin: true }`.
7. **Self-promotion on update**: `uid: "user1"` attempting `update` on `/users/user1` modifying `{ role: "founder" }`.
8. **Self-reactivation when suspended**: Suspended user `uid: "user1"` attempting `update` on `/users/user1` setting `{ status: "active" }`.
9. **Spoofed founder email without `email_verified`**: `request.auth.token.email == "alfanmudi02@gmail.com"` with `email_verified: false` attempting `list` on `/users`.
10. **ID poisoning (oversized or invalid path ID)**: Attempting `create` on `/users/<150-char string>` or `/conversations/bad.id`.
11. **Timestamp forgery**: Attempting `create` on `/users/user1` with a backdated `createdAt` not equal to `request.time`.
12. **Ordinary user writing `/systemSettings/global` or reading `/aiEvents`**: `uid: "user1"` attempting `update` on `/systemSettings/global` or `list` on `/aiEvents`.
