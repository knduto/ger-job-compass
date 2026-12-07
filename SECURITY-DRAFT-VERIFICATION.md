# Selected six security fixes — accepted 2026-12-07

## Rules and checked surfaces

- Saved search terms must remain private: read manual/city start handlers, shared startRun and Live-Abruf keyword controls. Owner-scoped RLS reads and exact counts tested with separate accounts.
- Only designated administrators may refresh shared jobs, and only their own running refresh: read/tested manual start/step/finish, city start/step/finish/abandon, ownership helper, role policies and has_role. Authorization precedes privileged imports. Ownerless, completed, mismatched-type and other-owner runs fail closed.
- Login codes must prove a correct password step and work only once: read request/send/resend/verify, auth page, challenge helper and atomic database function. Tests cover invalid/missing proof with zero victim writes, expiry, five attempts, concurrent attempts, duplicate consumption and authenticated identity after token exchange. Random 32-byte challenge stays in page memory; its hash alone is stored.
- Daily cron and shared helpers were read. Cron retains its existing unscoped reads/count and separate token authorization, intentionally outside these six findings (OPEN-001).
- Job-detail refresh, Reports analysis, recovery and session/logout behavior are outside these findings and unchanged. No other finding was fixed or ignored.

## Verification

Run `bunx vitest run --config vitest.security.config.ts src/lib/selected-security.test.ts --maxWorkers=2`.
Tests use real local authentication, RLS and database functions and actual handler bodies. Only BA responses/email transport are stubbed; no invented jobs inserted.

Signed-in browser check: non-admin manual refresh denied; temporarily authorized draft test user completed a real BA Ilmenau city refresh: 4/4 steps, 41 listings, read back through history and database, no page errors. Temporary role removed and zero roles confirmed. The script's cleanup initially failed due to write permissions; service-only draft cleanup succeeded separately. Completed runs were not altered.

Credential screen inspected visually. Actual email delivery and the browser emailed-code flow were intentionally not exercised. Password/code handlers and token exchange tested without email or John's credentials.

## Changes and acceptance

Migration `0014_secure_refresh_ownership_and_login_challenges.sql` applied only to the draft. Matching review-only rollback in `drizzle/rollbacks/`; additive structure, operational restriction flagged in MIGRATIONS.md. Acceptance applies structure to the app; draft data never moves to the app.

Changed: sync.functions.ts, sync.server.ts, sync-access.server.ts, mfa.functions.ts, login-challenge.server.ts, routes/auth.tsx, generated database types, migration/rollback, tests/config, roadmap and architecture/migration documentation.

John explicitly reviewed and accepted this draft. The platform confirmed the merge on 2026-12-07. The confirmed jknduto@gmail.com account was assigned its administrator role after acceptance; the role, refresh ownership column and atomic login function were read back from the main database. No other account was promoted.

Post-merge regression rerun was attempted but could not execute: the suite deliberately requires the isolated local backend, unavailable in this main environment. The 15 passing draft checks and signed-in real-data refresh above remain the recorded execution evidence; this is not a new post-merge end-to-end verification. Actual emailed-code delivery remains unverified. Only the six selected findings are updated; OPEN-001 and all other findings remain outside this acceptance.
