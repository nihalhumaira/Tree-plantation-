# Security Specification (Phase 0)

## 1. Data Invariants
1. Only verified admin accounts (owner email `MILE483743@gmail.com` with `email_verified == true` or a document in `/admins/{request.auth.uid}` with `email_verified == true`) can create, update, or delete `/companies`, `/sponsorships`, `/trees`, `/admins`, or `/meta/seed`.
2. Every `/sponsorships/{sponsorshipId}` document must reference an existing or atomically created `/companies/{companyId}` document (`existsAfter(...)`).
3. Every string and list field is strictly bounded in length/size, document IDs match `^[a-zA-Z0-9_-]{1,128}$`, `createdBy` / `addedBy` must match `request.auth.uid` on create, and `createdBy` / `createdAt` are immutable on update.
4. `createdAt` and `updatedAt` must equal `request.time`.
5. `/admins/{adminUid}` contains PII (`email`) and is readable only by the matching user (`request.auth.uid == adminUid`) or an authorized admin, and listable only by authorized admins.
6. Every `/trees/{treeId}` document must use an allowed status (`alive_verified`, `planted_pending`, `need_care`), bounded string/photo fields, and non-negative `updatedAtMs`.

## 2. The "Dirty Dozen" Payloads (Expected: PERMISSION_DENIED)
1. Unauthenticated create on `/companies/walton` -> DENIED (`request.auth == null`).
2. Non-admin authenticated create on `/companies/evil` -> DENIED (`!isAdmin()`).
3. Unverified email admin token (`email_verified: false`) writing `/companies/walton` -> DENIED (`!isVerified()`).
4. Shadow field injection (`isVerified: true`) in `/companies/walton` create/update -> DENIED (`hasOnly` check).
5. Oversized string (>120 chars in `company.name`) -> DENIED (`size()` check).
6. Invalid document ID (`companies/bad..id!!` or 129+ chars) -> DENIED (`isValidId()`).
7. Identity spoofing (`createdBy: "someone_else"`) on `/sponsorships/rec1` -> DENIED (`createdBy == request.auth.uid`).
8. Orphaned sponsorship (`companyId: "nonexistent"`) -> DENIED (`existsAfter()` check).
9. Client-forged timestamp (`createdAt: new Date(0)`) -> DENIED (`createdAt == request.time`).
10. Unbounded species array (>20 entries) on `/sponsorships/rec1` -> DENIED (`species.size() <= 20`).
11. Non-admin reading another user's `/admins/otherUid` or listing `/admins` -> DENIED (PII isolation).
12. Mutating `createdAt` or `createdBy` during `/sponsorships/rec1` or `/trees/t1` update -> DENIED (`incoming().createdBy == existing().createdBy && incoming().createdAt == existing().createdAt`).
13. Invalid tree status (`status: "unknown"`) or non-admin write on `/trees/SAF-KUR1-001` -> DENIED (`isAdmin()` and enum check).
