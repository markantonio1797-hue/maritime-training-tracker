# Maritime Training Tracker PRO — Security Stage 1

## Changes
- Database reads and writes now pass through `secureTransaction()`, which denies access while the application is locked.
- Initial IndexedDB open no longer renders personal records before successful authentication.
- Protected dashboard, training, renewal history, document, medical, and archive views refresh after successful login.
- Added a five-minute inactivity lock.
- Added immediate locking when the document becomes hidden/backgrounded.
- Added a temporary 30-second lockout after five failed login attempts (in-memory for this stage).
- Added an IndexedDB version-change handler that closes the connection and locks the application.

## Compatibility and data safety
- Existing database name, version, object stores, key paths, and record formats are unchanged.
- No records are deleted, rewritten, migrated, or encrypted in this stage.
- Existing PBKDF2-SHA-256 password hashing remains unchanged.

## Important limitations
- This is an application-level access-control stage, not full database encryption. A person who can modify the application JavaScript or control a rooted device may bypass client-side checks.
- The temporary login lockout is not tamper-resistant and resets when the app reloads. Stronger persistent/rate-limited authentication belongs in a later security stage.
- AES-GCM encryption, key derivation/recovery, encrypted attachments, and encrypted backup are not included yet.

## Required tests before release
1. Open the app with an existing administrator account; verify login is required.
2. Verify training, COP, document, medical, renewal-history, and archive records appear after login.
3. Verify all existing create/edit/delete/view/download flows still work after login.
4. Logout and verify no protected views refresh and all database transactions are denied.
5. Background the app and verify it locks when returning.
6. Leave the app idle for five minutes and verify it locks.
7. Enter an incorrect password five times and verify the temporary lockout.
8. Export a backup before testing and verify the backup remains restorable.
