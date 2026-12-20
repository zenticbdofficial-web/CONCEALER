# Security Specification — Shaj Kotha Order Sheets

## 1. Data Invariants

1. **Strict Ownership Isolation (PII Protection)**: Customer names (`name`) and delivery addresses (`addr`) are PII. Every document lives under `/users/{userId}/projects/{projectId}` (or `/orders/{orderId}`) and is readable and writable **only** when `request.auth != null`, `request.auth.token.email_verified == true`, `request.auth.uid == userId`, and `resource.data.ownerId == request.auth.uid`.
2. **Master Gate Sync**: Every write (`create`, `update`, `delete`) to `/orders/{orderId}` verifies that the parent project document exists and is owned by `request.auth.uid`.
3. **Immutable Lineage & Identity**: `ownerId`, `projectId`, and `createdAt` cannot be modified after creation.
4. **Server Timestamps Only**: `createdAt` on create and `updatedAt` on create/update must equal `request.time`.
5. **Exact Schema & Length Bounds**: No shadow fields allowed (`hasAll` + `hasOnly` on create, `affectedKeys().hasOnly(...)` on update). Every string enforces explicit `.size()` limits and regex patterns synced with `firebase-blueprint.json`.
6. **Path ID Hardening**: Single-document operations validate `isValidId()` (`^[a-zA-Z0-9_\-]+$`, max 128 chars) on `userId`, `projectId`, and `orderId`.

## 2. The "Dirty Dozen" Adversarial Payloads

| # | Attack | Collection | Malicious Payload / Request | Expected Result |
|---|--------|------------|-----------------------------|-----------------|
| 1 | Unauthenticated Read | `projects` | `GET /users/u1/projects/p1` with `auth: null` | `PERMISSION_DENIED` |
| 2 | Cross-Tenant Read (PII Leak) | `orders` | `GET /users/u1/projects/p1/orders/o1` as `u2` | `PERMISSION_DENIED` |
| 3 | Unverified Email Write | `projects` | `CREATE /users/u1/projects/p1` with `email_verified: false` | `PERMISSION_DENIED` |
| 4 | Owner Spoofing on Create | `projects` | `CREATE /users/u1/projects/p1` with `ownerId: "victim"` | `PERMISSION_DENIED` |
| 5 | Orphan Order (Missing Parent) | `orders` | `CREATE /users/u1/projects/missing/orders/o1` | `PERMISSION_DENIED` |
| 6 | Mismatched `projectId` | `orders` | `CREATE /users/u1/projects/p1/orders/o1` with `projectId: "p2"` | `PERMISSION_DENIED` |
| 7 | Shadow / Ghost Field | `projects` | `CREATE` or `UPDATE` with extra field `isAdmin: true` | `PERMISSION_DENIED` |
| 8 | Timestamp Forgery | `orders` | `CREATE` with `createdAt: "2020-01-01T00:00:00Z"` | `PERMISSION_DENIED` |
| 9 | Mutate Immutable Field | `orders` | `UPDATE` changing `ownerId`, `projectId`, or `createdAt` | `PERMISSION_DENIED` |
| 10 | Value Poisoning (Invalid Numeric) | `orders` | `UPDATE` with `cod: "NaN; DROP TABLE"` | `PERMISSION_DENIED` |
| 11 | Resource Exhaustion (Oversized String) | `orders` | `UPDATE` with `addr: "x".repeat(5000)` | `PERMISSION_DENIED` |
| 12 | ID Poisoning | `projects` | `CREATE /users/u1/projects/bad$id%20spaces` | `PERMISSION_DENIED` |

## 3. Red Team Audit Matrix

- **Identity Spoofing**: Blocked (`ownerId == request.auth.uid` on create, `incoming().ownerId == existing().ownerId` on update, `userId == request.auth.uid`).
- **Email Spoofing**: Blocked (`request.auth.token.email_verified == true` enforced via `isVerifiedUser()`).
- **PII Blanket Read**: Blocked (no `allow read: if isSignedIn()`, `get` and `list` enforce `request.auth.uid == userId && existing().ownerId == request.auth.uid`).
- **Query Trust Leak**: Blocked (`allow list` evaluates `resource.data.ownerId == request.auth.uid`).
- **Shadow Update / Value Poisoning**: Blocked (`isValidOrderProject` / `isValidOrderRow` always wraps `allow update`, plus `affectedKeys().hasOnly(...)`).
- **Denial of Wallet Evaluation Order**: Auth check -> static validation (`isValidId`, `isValid*`) -> relational `get`/`exists`.
