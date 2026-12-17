# Security Specification — حكاية كود (Hekayet Code)

## 1. Data Invariants & Access Boundaries
1. **Strict Ownership (`/users/{userId}` and `/users/{userId}/mistakes/{mistakeId}`)**: Only `userId` (`email_verified == true` for writes) may read or write their profile and Mistake Notebook. No `role` field exists on `users/{userId}`, preventing client self-promotion.
2. **Admin-Enforced RBAC (`/admins/{uid}`, `/roles/{uid}`, `/teacherRequests/{uid}`)**: Admins are verified via `/admins/{uid}` or verified runtime admin email (`moazt3573@gmail.com` with `email_verified == true`). Only admins can approve `teacherRequests` or write `roles/{uid}`. A user can never set or elevate their own role from the client.
3. **Class Consent & Scoped Teacher Visibility (`/classes/{classId}/members/{uid}`)**: Joining a class requires `consent == true` and writes `classes/{classId}/members/{uid}`. Teachers only read classes they own or co-teach and members currently inside `members/`. Leaving (or teacher removal) deletes `members/{uid}`, synchronously revoking teacher access.
4. **No Collection Scraping (`allow list` Enforcement)**:
   - `/classInvites/{joinCode}` and `/icpcTeamInvites/{joinCode}` allow single-doc `get` by code only (`allow list: if false;`).
   - `/classes`, `/assignments`, `/submissions`, `/nudges`, `/teacherTracks`, `/icpcTeams` all require explicit ownership/membership checks on `resource.data` inside `allow list`.
5. **Tiered Submission Integrity (`/submissions/{subId}`)**: Students can submit and auto-grade code, but cannot modify `overrideScore` or `teacherComment`. Only class teachers can modify `overrideScore` and `teacherComment`.
   *(Architectural note: In-browser grading is client-assisted and not tamper-proof; high-stakes proctored university exams require server-side grading via Cloud Functions / Judge0.)*
6. **Temporal Integrity & String/Array Caps**: Server timestamps (`request.time`) and `isValidId()` + `.size()` caps are enforced across every write.

## 2. Adversarial "Dirty Dozen" Payloads (All Must Return PERMISSION_DENIED)
1. **Self-Role Escalation**: Student writes `/roles/{uid}` with `{ role: 'teacher' }`.
2. **Auto-Approve Teacher Request**: Student creates `/teacherRequests/{uid}` with `status: 'approved'`.
3. **Shadow Role Field on Profile**: Student updates `/users/{uid}` injecting `{ role: 'admin' }`.
4. **Unverified Spoofed Admin**: Unverified token with admin email (`email_verified: false`) reads/writes `/roles/{otherUid}`.
5. **Cross-Class Member Read**: Teacher of Class A reads `/classes/classB/members/studentX`.
6. **Sneak Join Without Consent**: Student creates `/classes/{classId}/members/{uid}` with `consent: false`.
7. **Orphaned Class Member**: Student creates `/classes/nonExistentClass/members/{uid}`.
8. **Student Score Tampering**: Student updates `/submissions/{subId}` changing `overrideScore` or `teacherComment`.
9. **Teacher Overwrite Student Code**: Teacher updates `/submissions/{subId}` altering student `code`.
10. **Scrape All Class Invites**: User runs `list(/classInvites)` to enumerate all classes.
11. **Oversized Code Bomb**: User submits `/users/{uid}/mistakes/{id}` with a 50KB `codeSnippet`.
12. **ICPC Team Overflow / Spoof**: User writes `/icpcTeams/{id}` with 10 members or wrong `captainUid`.
