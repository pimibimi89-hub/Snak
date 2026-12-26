# Neon Snake Authentication — Security Specification

## Data Invariants
1. **Default Deny**: All unspecified Firestore paths reject read and write operations.
2. **Owner-Only Profile Access**: `/users/{userId}` can only be read (`get`), created, or updated by the authenticated user where `request.auth.uid == userId`. Bulk listing (`list`) and deletion (`delete`) are forbidden.
3. **Zero Plaintext Passwords**: Passwords are handled exclusively by Firebase Authentication (`Email/Password` provider) using a normalized internal identifier (`<usernameLower>@users.neonsnake.app`). No password, hash, or auth email is ever stored in Firestore.
4. **Atomic Unique Username Reservation**: Creating `/users/{userId}` requires atomically creating `/usernames/{usernameLower}` in the same `writeBatch`, verified bidirectionally with `existsAfter()` and `getAfter()`.
5. **No Username Hijacking or Scraping**: `/usernames/{usernameLower}` supports single-document `get` (to check availability on Sign Up) with strict format validation, while `list`, `update`, and `delete` are forbidden.
6. **Immutable Identity Fields**: After creation, `uid`, `playerId`, `username`, `usernameLower`, and `createdAt` cannot be modified. Profile updates may only affect `name`, `bio`, `bestScore`, and `updatedAt`.
7. **Strict Server Timestamps**: `createdAt` (on create) and `updatedAt` (on create and update) must strictly equal `request.time`.
8. **Strict Key & Size Bounds**: Every document enforces `hasAll` + `hasOnly` on create, `affectedKeys().hasOnly(...)` on update, and explicit string/number bounds matching `firebase-blueprint.json`.

## Dirty Dozen Test Payloads (Expected: `PERMISSION_DENIED`)
1. **Plaintext Password Injection**: Creating `/users/{uid}` with an extra `password: "secret123"` field.
2. **Privilege Escalation (Ghost Field)**: Creating `/users/{uid}` with `isAdmin: true` or `role: "admin"`.
3. **Cross-User Profile Read**: Authenticated User A calling `getDoc('/users/userB')`.
4. **User Directory Scraping**: Authenticated or unauthenticated caller running `getDocs('/users')`.
5. **Username Enumeration Scraping**: Calling `getDocs('/usernames')`.
6. **Identity Spoofing on Create**: Creating `/users/userA` with `uid: "userB"` or `/usernames/cool` with `uid: "userB"`.
7. **Orphaned Profile Write**: Creating `/users/userA` without atomically creating `/usernames/{usernameLower}` in the same batch.
8. **Orphaned Username Squat**: Creating `/usernames/squatter` without atomically creating `/users/{uid}` in the same batch.
9. **Immutable Username Overwrite**: Updating `/users/userA` to change `username`, `usernameLower`, `playerId`, or `createdAt`.
10. **Client Timestamp Forgery**: Creating or updating with a backdated or future `createdAt` / `updatedAt` timestamp instead of `request.time`.
11. **Oversized String / Resource Poisoning**: Creating or updating `name` with 500 characters or `bio` with 1,000 characters, or querying `/usernames/{150-char-junk}`.
12. **Score Type Poisoning / Negative Score**: Updating `bestScore` to `"999999"` (string) or `-50` or `99999999`.
