# Security Specification — SGPC Media Member Accounts

## Data Invariants
1. Every document in `/users/{userId}` MUST have `uid == userId == request.auth.uid`.
2. Users may ONLY read (`get`), create, and update their own `/users/{userId}` document. Collection-wide `list` queries on `/users` are strictly denied to prevent PII email enumeration.
3. Every string field has strict type and length bounds (`uid <= 128`, `email <= 254`, `displayName <= 100`, `provider in ['google', 'password']`).
4. `uid` and `createdAt` are immutable after creation; `createdAt` and `updatedAt` must equal `request.time`.
5. No shadow/ghost fields may be written (`hasAll` + `hasOnly` on create; `affectedKeys().hasOnly(...)` on update).

## Dirty Dozen Adversarial Payloads
1. Unauthenticated read of `/users/user123` -> PERMISSION_DENIED
2. Cross-user read of `/users/otherUser` by `user123` -> PERMISSION_DENIED
3. Collection `list` on `/users` by `user123` -> PERMISSION_DENIED
4. Create `/users/otherUser` while signed in as `user123` -> PERMISSION_DENIED
5. Create `/users/user123` with mismatched `uid: "otherUser"` -> PERMISSION_DENIED
6. Create `/users/user123` with extra shadow field `isAdmin: true` -> PERMISSION_DENIED
7. Create `/users/user123` with oversized `displayName` (>100 chars) -> PERMISSION_DENIED
8. Create `/users/user123` with invalid `provider: "anonymous"` -> PERMISSION_DENIED
9. Create `/users/user123` with forged client `createdAt` timestamp != `request.time` -> PERMISSION_DENIED
10. Update `/users/user123` trying to mutate immutable `uid` or `createdAt` -> PERMISSION_DENIED
11. Update `/users/user123` injecting ghost field `role: "admin"` -> PERMISSION_DENIED
12. Delete `/users/user123` or access `/arbitrary/doc` -> PERMISSION_DENIED
