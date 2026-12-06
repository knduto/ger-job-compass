<!-- LOVABLE:BEGIN -->
> [!IMPORTANT]
> This project is connected to [Lovable](https://lovable.dev). Avoid rewriting
> published git history — force pushing, or rebasing/amending/squashing commits
> that are already pushed — as it rewrites history on Lovable's side and the
> user will likely lose their project history.
>
> Commits you push to the connected branch sync back to Lovable and show up in
> the editor, so keep the branch in a working state.
<!-- LOVABLE:END -->

# Architecture rules

- Manual/city refreshes require a stored administrator role through the authenticated client before privileged imports; each mutation requires the caller's running, matching-type owned run, and keyword lists/counts use owner-scoped RLS reads. Daily cron remains separately authorized and unchanged because it is outside this selected fix.
- Login verification requires an in-memory password-issued random challenge whose hash selects a specific code row; a service-only database function atomically enforces five attempts and one-time consumption, so email/code alone cannot change attempts or issue a session.

- Job data comes only from the Arbeitsagentur API: search `pc/v6/jobs`, details `pc/v4/jobdetails/{base64(refnr)}` with `X-API-KEY: jobboerse-jobsuche` — v4 search and v6 details return 403.
- Sync logic lives in `src/lib/sync.server.ts`, shared by manual, city, and daily runs; city runs call one keyword/IT-field pair per request and finalize exact deduplicated totals without rebuilding global snapshots — short requests prevent page-level timeouts while preserving accurate counts.
- Each keyword is queried per IT berufsfeld from `src/lib/it-fields.ts` (exact API facet names); only postings with a German location are stored — keeps data IT-only and Germany-only.
- Jobs are upserted by `refnr` and only marked expired after a complete, error-free run where they were unseen for 3 days — never deleted, so history is preserved.
- Job/sync tables are written only via service role on the server; the browser reads them through RLS (authenticated), and `applications` is scoped to `auth.uid()`.
- City/employer aggregates are SQL views (`city_stats`, `employer_stats`, `city_employer_share`) with security_invoker; "new" counts use the agency's first-publication date, not our first_seen.
- Daily cron token is stored in vault as `daily_sync_token` (set via `set_daily_sync_token`, service_role only) and matches `LOVABLE_CRON_SECRET`.

- Language classifications and daily market snapshots are evidence-based derivatives of stored Arbeitsagentur listings; vague German wording never receives an inferred CEFR level.
- Visa/work-permit feasibility (`job_visa_feasibility`, `src/lib/visa-feasibility.server.ts`) is an evidence-based derivative of stored descriptions: a status is set only from a matching, non-negated phrase with its exact excerpt stored; precedence restricted > work_permit_required > international_friendly > unspecified; agency 404s are stored as unspecified with flag `unavailable` so they are never retried.
- Cover letters (`src/lib/cover-letter.ts`) are deterministic templates from stored listing data and user inputs, never AI prose; sections with missing data are omitted and only listing skills the user also named are cited — keeps applications factual.
- Tech stack, seniority and remote mode (`job_tech_stack`, parser in `src/lib/tech-stack.ts`) are an evidence-based derivative of stored descriptions: a curated taxonomy with boundary-safe regex and aliases, negated mentions ignored, bonus only from section/phrase cues (core wins), title-first seniority, and the agency homeoffice flag is supporting evidence only; every finding stores its exact excerpt and BA 404s are stored with flag `unavailable`.
- City-sync selection uses inline segmented buttons and a local error boundary so a control failure cannot replace the entire Live-Abruf page.
- Global error handling preserves TanStack server-function responses and renders the standalone HTML error page only for document requests — RPC errors must remain catchable inside their calling section.

# Process rules

- Every new database migration must include a matching rollback file in `drizzle/rollbacks/`, update `MIGRATIONS.md`, classify the migration as backward-compatible or breaking using the documented criteria, and flag ambiguous cases for review.
- Every planned stage of work must be built in an isolated draft first, reviewed and explicitly accepted by John, and only then merged into the main project; never write staged work directly to main before that review.
- Never commit `.env` or any file containing secrets; commit only `.env.example` with safe placeholder values, and keep `.env` plus environment-specific variants ignored by Git.
- Auth gate reads the local session and never signs out on transient validation errors — prevents cross-tab logout cascades.
- Keep Cloud public registration disabled; tech-stack derivatives of public listings remain shared read-only among provisioned accounts, rather than treating them as user-owned profiles.
- The Strategie-Berater (`/advisor`) derives rankings and trade-off statements deterministically from stored aggregates in `src/lib/advisor-metrics.ts` (pure functions, no AI text) — keeps settlement advice reproducible and evidence-based.
- Rent/settlement figures (`city_housing_benchmarks`, `user_settlement_settings`, `src/lib/settlement-metrics.ts`) come only from per-user entries with a required source and year; Warmmiete drives all budget/runway metrics, and missing utilities stay missing unless the user opts into their own cited national value (rows labelled as such) — keeps settlement advice evidence-based.
