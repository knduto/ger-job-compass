# Reporting upgrade

# Selected six security fixes (this isolated draft only)

- [x] Owner-scoped manual/city keywords and exact counts (366147595c3aeb0d, d61ea6749198c5cf)
- [x] Administrator gate and run ownership on every manual/city mutation (99367a5fdb5240cb, 9cbeb41f7258f6d6, e3f6ce8b8da0c84e)
- [x] Password-issued challenge and atomic code verification (e6c12b349b3a7680)
- [x] Additive migration, rollback, documentation, regression tests and draft verification
- [ ] John confirms intended production administrator before assignment/acceptance (no production role assigned)
- [ ] Review and acceptance by John; daily cron OPEN-001 stays outside this scope

- [x] Add evidence-based language processing and daily snapshots
- [x] Build filterable reports with city, language, employer, lifecycle, and trend sections
- [x] Add PDF and Excel downloads from the current report filters
- [x] Add language coverage to data health
- [x] Fix Live-Abruf search-term layout
- [x] Verify build, downloads, and authenticated screens

# Permanent city-request crash repair

- [x] Replace unstable area and scope popup controls
- [x] Contain city-section render and request failures
- [x] Mark interrupted city runs incomplete
- [x] Verify repeated selections and both signed-in request scopes
# Engineering process setup (each stage built in a draft, merged only after user accepts)

- [x] Stage 1: rollback files for 0000–0006, MIGRATIONS.md, seed script (in draft)
- [x] Stage 2: README.md, SETUP.md + .env.example, STACK.md, REQUIREMENTS.md (in draft)
- [x] Stage 3: ARCHITECTURE.md, CHANGELOG.md
- [x] Stage 4: CONTRIBUTING.md, DEPLOYMENT-LOCAL.md (full local-host guide), AGENTS.md updates (in draft)

# Two-step login (MFA) and lockdown

- [x] Remove public registration and the public password-reset entry point from the login screen
- [x] Two-step login: password, then a 6-digit code sent by e-mail (10 minutes, rate limited, hashed at rest)
- [x] New `login_codes` table (0007) with rollback and migration log row
- [ ] Apply auth settings (signups off, anonymous off, no auto-confirm, leaked-password check on) — blocked: must be done from the main project, not this draft
- [ ] Set up the e-mail sender domain so login codes can actually be delivered — blocked: needs a domain you own
- [ ] Verify the code screen end-to-end (code delivered, wrong code, successful sign-in) — blocked: the codes table only exists after this draft is accepted

# Sprachanalyse in Masse

- [x] Massenanalyse aller Stellen (Blöcke von 25, nie doppelt) mit Fortschritt, Pause und Stopp
- [x] Geschätzte CEFR-Stufen (nur aus expliziten Formulierungen) plus Filter und Export
- [x] Entfernte Stellen (Arbeitsagentur 404) werden als "nicht mehr verfügbar" dauerhaft verbucht statt als Fehler zu blockieren
- [x] Gespeicherte Beschreibungen werden wiederverwendet statt erneut abgerufen
- [x] Sprachfilter und Sprach-Badges auf der Seite "Jobs erkunden"

# Explore pagination (in draft)

- [x] Keep results visible while the next page loads
- [x] Pager above and below the list: first/last, numbered pages, jump-to-page, 25/50/100 per page, scroll to top

# Chancenkarte visa / work-permit scanner (in draft)

- [x] Evidence-based, negation-aware scanner with unit tests
- [x] Bulk runner (25 per block, unavailable counted) and status table on Reports
- [x] Job detail card, Explore filter and list badge
- [ ] Database table goes live when this draft is accepted; then run the scanner and verify Explore/job detail with real data
- [ ] Copy staged migration into drizzle/migrations/0009 and add drizzle/rollbacks/0009 — blocked: drizzle folder is read-only in this draft

# Open items

- [ ] OPEN-001: daily cron still reads/counts all owners' keywords; intentionally unchanged outside these six findings. Manual/city reads/counts are fixed in this draft. Separate authorization required for cron.
- [ ] Provide the complete raw `AGENTS.md` read from the corrected draft before acceptance.

# Reports mass-analysis crash repair (in draft)

- [x] Single SQL lookup for pending work (staged; applies when the draft is accepted), small 10-job blocks with an 18 s time cap
- [x] Inline stop message with retry, local error boundaries around both runners, counters protected from auto-translation
- [ ] Copy staged migration into drizzle/migrations/0010 and add drizzle/rollbacks/0010 (+ missing 0009 rollback) — blocked: drizzle folder is read-only in this draft (MIGRATIONS.md row added)
- [ ] Signed-in multi-block run of both runners — blocked: the new lookup only exists after this draft is accepted
