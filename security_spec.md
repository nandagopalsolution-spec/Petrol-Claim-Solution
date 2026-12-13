# Fujitec Petrol Claim — Security Specification (Phase 0 TDD)

## 1. Data Invariants
1. **Strict Ownership & PII Isolation**: A `/users/{userId}` document containing PII (`email`, `efNo`, `signatureDataUrl`) can only be read by its owner (`request.auth.uid == userId`) or a verified Admin.
2. **No Self-Assigned RBAC Roles**: Users cannot create or mutate `/roles/{userId}` or elevate their own `role` / `canEditRate` field in `/users/{userId}`.
3. **Master Gate on Claim Entries**: A `/claimMonths/{claimMonthId}/entries/{entryId}` record cannot be created, updated, or deleted unless the parent `/claimMonths/{claimMonthId}` exists, belongs to `request.auth.uid`, and its status is `Draft` or `Rejected` (or actor is Admin).
4. **Terminal State Locking**: Once a `/claimMonths/{claimMonthId}` reaches status `Issued`, no non-Admin user may modify it.
5. **Sequential Workflow Transitions**: Claim month status transitions strictly follow `Draft -> Submitted -> Checked -> Approved -> Issued` (with `Rejected` returning to `Draft` for re-submission). State shortcutting (e.g. `Draft -> Issued`) is forbidden.
6. **Immutable Metadata & Temporal Integrity**: `createdAt`, `ownerId`, and `claimMonthId` cannot be altered after creation. All `createdAt` / `updatedAt` timestamps must match `request.time`.
7. **Strict Schema & Bounds**: Every document write is validated by an `isValid<Entity>()` blueprint enforcing `keys().hasAll(...)` / `keys().hasOnly(...)`, type checks, string `.size()` bounds, numeric non-negativity, and `isValidId()` regex (`^[a-zA-Z0-9_\-]+$`).
8. **Append-Only Audit Logs**: `/auditLogs/{logId}` documents cannot be updated or deleted once created.

## 2. The "Dirty Dozen" Adversarial Payloads
1. **Identity Spoofing (ClaimMonth)**: User A attempts to create a `ClaimMonth` with `ownerId: "user_B"`. -> `PERMISSION_DENIED`
2. **Role Self-Escalation (UserProfile)**: Employee creates or updates `/users/{uid}` setting `role: "Admin"` or `canEditRate: true`. -> `PERMISSION_DENIED`
3. **Shadow Field Injection (Vehicle)**: User creates a `Vehicle` containing an undeclared ghost field `isVerified: true`. -> `PERMISSION_DENIED`
4. **Master Gate Bypass (Locked Month Entry)**: Employee attempts to add/edit an entry under a `ClaimMonth` whose status is `Submitted`. -> `PERMISSION_DENIED`
5. **Orphaned Entry Injection**: Employee attempts to create an entry under a non-existent `claimMonthId`. -> `PERMISSION_DENIED`
6. **Workflow State Shortcutting**: Employee attempts to update `ClaimMonth` directly from `Draft` to `Approved` or `Issued`. -> `PERMISSION_DENIED`
7. **Terminal State Mutation**: Non-admin attempts to update an `Issued` `ClaimMonth`. -> `PERMISSION_DENIED`
8. **ID Poisoning**: Attacker attempts to write to `/vehicles/$$invalid..id..1500chars` violating `^[a-zA-Z0-9_\-]+$`. -> `PERMISSION_DENIED`
9. **Resource Exhaustion / String Overflow**: Attacker submits a `ClaimEntry` with a 5,000-character `remarks` field (limit 500). -> `PERMISSION_DENIED`
10. **PII Cross-Read**: User A attempts to `get` `/users/{userB}` to harvest email and signature. -> `PERMISSION_DENIED`
11. **Unverified Email Spoofing**: User with `email: "nanda.emee@gmail.com"` and `email_verified: false` attempts admin read/write. -> `PERMISSION_DENIED`
12. **Audit Log Tampering**: Authenticated user attempts to `update` or `delete` an existing `/auditLogs/{logId}` record. -> `PERMISSION_DENIED`
