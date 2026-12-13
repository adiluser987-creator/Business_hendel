# NamkeenFlow Security Specification

## 1. Data Invariants
1. No unauthenticated user may read or write any document in `/users` or `/businesses`.
2. Users must have a verified email (`request.auth.token.email_verified == true`) for all writes and authenticated reads.
3. User PII (`email`, `phone`) under `/users/{userId}/private/info` is readable/writable strictly by `userId == request.auth.uid`.
4. Every business subcollection enforces membership via `/businesses/{businessId}/members/{request.auth.uid}` where `status == 'active'`.
5. Only the Business Owner (`businesses/{businessId}.ownerId == request.auth.uid` or active member with `baseType == 'owner'`) can create, update, or delete `/roles/{roleId}`, `/members/{memberUid}`, `/invites/{inviteId}`, or delete records in operational collections unless a custom role explicitly grants that specific module's delete permission.
6. Production Manager and Packing Manager roles cannot delete any records in any collection (`productionDelete == false`, `packingDelete == false`).
7. Non-owner members cannot escalate their own role or modify `permissions`, `roleId`, or `baseType` on their own `members` document.
8. Completed `productionOrders` and `packingOrders` are locked from further status edits by non-owners once `status == 'completed'`.
9. All timestamps (`createdAt`, `updatedAt`) are strictly validated against `request.time`, and `createdAt` / `ownerId` / `assignedBy` / `createdBy` are immutable after creation.

## 2. Dirty Dozen Attack Payloads (Must Return PERMISSION_DENIED)
1. Unauthenticated read on `/businesses/biz-1/products/sev`.
2. Unverified email user (`email_verified: false`) attempting write even if email matches `adil.user987@gmail.com`.
3. Production Manager attempting `deleteDoc` on `/businesses/biz-1/productionOrders/po-1`.
4. Packing Manager attempting `deleteDoc` on `/businesses/biz-1/packingOrders/pk-1`.
5. Production Manager attempting to self-escalate `baseType: "owner"` on `/businesses/biz-1/members/{uid}`.
6. Member injecting shadow field `{ isVerified: true }` on `/businesses/biz-1/products/sev`.
7. User A reading `/users/user-b/private/info` PII document.
8. Non-member attempting `list` on `/businesses/biz-1/customers`.
9. Packing Manager attempting to modify a `completed` packing order without owner permission.
10. Attacker writing 2KB string into `productId` path variable (`isValidId` check).
11. Client spoofing `createdAt` to a past timestamp instead of `request.time`.
12. Production Manager attempting to write a `LedgerEntry` or `Sale` when `salesWrite == false` and `paymentsWrite == false`.
