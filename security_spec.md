# DostiChat Security Specification (Phase 0 TDD)

## 1. Data Invariants
1. **PII Isolation**: `users/{userId}` (containing `email`, `phoneNumber`, `phoneNormalized`) is readable and writable strictly by its owner (`request.auth.uid == userId`). No list queries allowed.
2. **Non-Enumerability**: `publicProfiles` and `phoneDirectory` forbid `list` queries so attackers cannot scrape users or phone numbers; only exact-match `get` is permitted to verified users.
3. **Master Gate Membership**: Every read/list/create on `conversations/{conversationId}/messages/{messageId}` requires membership in `conversations/{conversationId}/members/{request.auth.uid}`.
4. **No Shadow Fields**: Every `create` validates both `keys().hasAll(...)` and `keys().hasOnly(...)`; every `update` validates `affectedKeys().hasOnly(...)` inside named action branches wrapped by `isValid[Entity](incoming())`.
5. **Immutable Ownership & Timestamps**: `uid`, `createdBy`, `senderId`, `createdAt`, `type` cannot be altered after creation. All `createdAt`/`updatedAt`/`editedAt` writes must equal `request.time`.
6. **Terminal Soft-Delete**: Once a message reaches `deleted == true`, no further updates are allowed.
7. **Inbox Anti-Spam**: A user may only create/update another user's `inbox/{conversationId}` entry if both caller and target are authoritative members of that exact conversation (`exists` / `existsAfter`).
8. **Size & Type Hardening**: Every ID matches `^[a-zA-Z0-9_\-]+$` (<=128 chars), every phone key matches `^[0-9]{7,15}$`, every string enforces `.size()` bounds.

## 2. The "Dirty Dozen" Attack Payloads
1. **Cross-User PII Read**: User B executes `get /users/userA` -> `PERMISSION_DENIED`.
2. **Phone Directory Scrape**: User A executes `list /phoneDirectory` -> `PERMISSION_DENIED`.
3. **Public Profile Scrape**: User A executes `list /publicProfiles` -> `PERMISSION_DENIED`.
4. **Phone Hijack**: User B writes `phoneDirectory/923001234567` with `uid: "userA"` or overwrites User A's entry -> `PERMISSION_DENIED`.
5. **Shadow Field Injection**: User A creates `/users/userA` with extra key `"isAdmin": true` -> `PERMISSION_DENIED`.
6. **Forged Sender Identity**: User A creates message in `conv1` with `senderId: "userB"` -> `PERMISSION_DENIED`.
7. **Outsider Message Read**: Non-member User C executes `list /conversations/conv1/messages` -> `PERMISSION_DENIED`.
8. **Fake Timestamp**: User A creates message with client timestamp `2020-01-01T00:00:00Z` -> `PERMISSION_DENIED`.
9. **Member Escalation**: Regular member updates `conversations/grp1/members/userB` to `role: "admin"` -> `PERMISSION_DENIED`.
10. **Inbox Spam Injection**: Stranger User C creates `/users/userA/inbox/fakeConv` without membership in `fakeConv` -> `PERMISSION_DENIED`.
11. **Terminal Delete Reopen**: User A edits a message whose existing state has `deleted: true` -> `PERMISSION_DENIED`.
12. **ID Poisoning**: User A writes `/conversations/bad!id$with*junk` -> `PERMISSION_DENIED`.
