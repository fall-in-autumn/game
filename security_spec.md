# Tumble Royale Firestore Security Specification (Phase 0 TDD)

## 1. Data Invariants
1. **Default Deny**: All unspecified document paths deny read and write.
2. **Owner-Only Private Profile (`/users/{userId}`)**: Only the verified authenticated owner (`request.auth.uid == userId && request.auth.token.email_verified == true`) can read, create, or update their own profile. No blanket `list` access on `/users`.
3. **Parent Gate & Subcollection Isolation (`/users/{userId}/matches/{matchId}`)**: A match record can only be created or read by the verified owner AND only when the parent `/users/{userId}` document exists. Match records are append-only (immutable after creation).
4. **Public Non-PII Leaderboard (`/leaderboard/{userId}`)**: Publicly readable (`get` and `list` strictly filtered by `resource.data.isPublic == true` and bounded to `limit <= 50`). Contains zero PII (`email`, `phone`, `photoURL` forbidden). Only the verified owner can create or update their own entry, synchronized atomically with `/users/{userId}`.
5. **Temporal Integrity**: `createdAt == request.time` on create; `updatedAt == request.time` on update; `createdAt` and `uid` are immutable on update.
6. **Strict Schema & Size Guards**: All IDs validated via `^[a-zA-Z0-9_\-]+$` (<= 128 chars), strings bounded (`displayName` 1..32, `bodyColor`/`patternColor` exact hex `^#[0-9a-fA-F]{6}$`), enums strictly allowlisted, shadow keys blocked via `hasOnly()`.

## 2. The "Dirty Dozen" Attack Payloads (All Must Fail with PERMISSION_DENIED)
1. **Identity Spoofing**: User A tries to create `/users/userB` with `uid: "userB"`.
2. **Ghost / Shadow Field Injection**: User A updates `/users/userA` adding `isAdmin: true`.
3. **Unverified Email Write**: Authenticated user with `email_verified: false` tries to create `/users/userA`.
4. **Oversized DisplayName (DoW)**: User A writes `displayName` of 500 characters.
5. **Invalid Color Injection**: User A writes `bodyColor: "javascript:alert(1)"`.
6. **Immutable `createdAt` Tampering**: User A updates `/users/userA` changing `createdAt`.
7. **Client Timestamp Forgery**: User A creates `/users/userA` with past timestamp instead of `request.time`.
8. **Negative Stat Manipulation**: User A sets `crowns: -5` or `totalScore: "999999"`.
9. **Path ID Poisoning**: User A tries to create `/users/userA/matches/bad$id!!` with invalid characters.
10. **Orphaned Subcollection Write**: User A writes `/users/userA/matches/m1` when `/users/userA` does not exist.
11. **Match History Tampering**: User A tries to update or delete an existing `/users/userA/matches/m1`.
12. **PII / Unfiltered List Scraping**: User A tries to `list` `/users` or `list` `/leaderboard` with `isPublic == false` or `limit > 50`.
