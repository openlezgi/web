# Community contribution release

Owner authorized completion and launch on 15 December 2026. This release is prepared from production commit `d567d5e`; production activation is pending service access and the checks below. Do not infer that a merged PR means submissions are enabled.

## Code and tests

The Express/EJS architecture and public IDS/NorthEuraLex dictionary stay intact. Contributions and administration remain disabled by default. Node 24 is the tested runtime. Run:

```fish
npm ci
npm test
npm run check
npm run build
```

Production build: `npm ci --include=dev && npm run build && npm prune --omit=dev`. Start: `npm start`. Bind `HOST=0.0.0.0` and let Render supply PORT. Keep the existing service and domain; do not create a second public service by applying a guessed Blueprint name. CI tests run against disposable PGlite PostgreSQL, never Neon.

## Clean database and restricted roles

1. In Neon, create a clean production database/branch without cloning development submissions. Keep development and staging separate. Retain the owner/migration credential outside the web service. Confirm the previously disclosed credential is rotated/revoked without copying it into chat or logs. If it is still shared with development, update the development secret securely as part of rotation.
2. Run `npm run db:migrate` with the owner URL supplied privately as `MIGRATION_DATABASE_URL`. The runner locks migrations and verifies checksums; it never uses DATABASE_URL as a fallback. Migrations 001–006 add contributions, sessions, token uniqueness, shared rate counters, the environment marker, canonical reverse-pair uniqueness, test flags and the approved-only export view. On an existing database, inspect conflicting pairs before applying 005; do not delete them blindly.
3. Review and execute `operations/production-roles.sql` as the migration owner in the new database. Runtime and export roles start NOLOGIN, have no elevated role memberships, and do not own tables. Configure their independent credentials through Neon's secure role flow and enable LOGIN. Ensure CONNECT is limited to the intended database, subject to provider-managed databases/roles. Keep migration ownership separate. Do not grant neon_superuser or schema CREATE.
4. Set a staging database marker to `staging` and production marker to `production`. Set DEPLOYMENT_ENVIRONMENT accordingly; it defaults to production. Startup verifies current database, role, privileges, the matching environment marker and migration columns, with sslmode=verify-full. Staging may set TURNSTILE_EXPECTED_HOSTNAME to its exact real hostname and use an independently configured widget; production requires openlezgi.org. Never point staging at the production or development database.
5. The `openlezgi_export` role reads only `community_export_records`; it cannot read sessions, pending/rejected text, token digests or test submissions. Set EXPORT_DATABASE_URL privately for local `npm run corpus:export`. Confirm nonempty approved-only output/checksums using isolated synthetic data; do not submit test sentences into the public corpus.

## Render configuration

Prepare these values in the existing service. Keep feature flags false until the database, real challenge and proxy checks pass.

| Setting | Value |
|---|---|
| NODE_ENV | production |
| DEPLOYMENT_ENVIRONMENT | production (staging only on the separate rehearsal service/database) |
| TURNSTILE_EXPECTED_HOSTNAME | openlezgi.org (exact separate hostname for staging) |
| NODE_VERSION | 24.14.0 |
| HOST | 0.0.0.0 |
| DICTIONARY_ENABLED | true |
| DICTIONARY_DATA_PATH | absent |
| CONTRIBUTIONS_ENABLED | false during preparation; true at launch |
| DATABASE_URL | restricted runtime URL; sslmode=verify-full |
| PRODUCTION_DATABASE_NAME | exact new production database name |
| PRODUCTION_DATABASE_ROLE | openlezgi_runtime |
| RATE_LIMIT_SECRET | independent random shared secret, at least 32 characters |
| TURNSTILE_ENABLED | true when submissions are enabled |
| TURNSTILE_SITE_KEY / TURNSTILE_SECRET_KEY | real widget keys; hostname openlezgi.org, action contribution |
| TRUST_PROXY_CIDRS | verified trusted proxy address ranges, preferred when paths vary |
| TRUST_PROXY_HOPS | fallback only after verifying every reachable path; never guess |
| ADMIN_ENABLED | true only after isolated authentication checks |
| ADMIN_USERNAME / ADMIN_PASSWORD_HASH | independent production administrator credentials |
| SESSION_SECRET | independent random session secret, at least 32 characters |

Do not place MIGRATION_DATABASE_URL or EXPORT_DATABASE_URL on the web service. Do not reuse development session/rate secrets. `scripts/generate-admin.ts` prints credentials: run it privately, never through a tool that captures its output publicly.

Use `/api/v1/health` as the contribution readiness check after activation. It returns 503 if the contribution database is unavailable; initial startup checks reject elevated, owner or mismatched roles. Dictionary statistics remain separately checked at `/api/v1/dictionary/stats`.

## Proxy and staging verification

Express's trust boundary determines both secure cookies and client addresses. A numeric hop count is unsafe when a shorter origin path is reachable. Do not trust CF-Connecting-IP or the leftmost XFF merely because a header exists. Verify the immediate Render proxy and any trusted Cloudflare ranges, header replacement, direct onrender.com access and HTTPS behavior. Configure only observed/provider-documented ranges. Tests cover different chain lengths and forged headers, but not the actual live infrastructure.

- Compare canonical-domain and direct-origin paths with no XFF and forged leftmost XFF values; ensure changing attacker-supplied prefixes does not create a new rate identity.
- Verify untrusted forwarded protocol cannot make an HTTP request count as HTTPS.
- Verify the administrator cookie is Secure, HttpOnly, SameSite=Strict, Path=/admin; anonymous/pre-login IDs cannot access moderation. Test login, session rotation, CSRF failures, logout, expiry and credential rotation.
- Verify real Turnstile on desktop/mobile. A valid token must match openlezgi.org/contribution, be single use, and create a pending contribution. Never auto-complete a challenge or submit consent on a person's behalf. Use an isolated rehearsal database for synthetic inputs; omit them from export using is_test or discard the rehearsal database through its normal recovery flow.

Browser access is required for the real widget/layout checks. Existing automated tests do not establish that these live checks passed.

## Release and rollback

- Confirm tests/typecheck/build, production dependency audit, no secrets in staged diff, no ML files, and the current dictionary/logo baseline is preserved.
- Confirm privacy and terms at `/privacy` and `/contribute/terms`, with private contact openlezgi@gmail.com. No analytics script on contribution, administration or policy pages. Consent version remains 1.0; accepted wording is stored server-side.
- Record previous Render deployment/settings. Merge/deploy only when production access and prerequisites are available. Activate contributions/admin only after checks; no translator service is enabled.
- Smoke-check dictionary search/sources/statistics, contribution form and metadata/stats, challenge rejection, request limits, pending moderation, private admin access and approved-only export. Keep original/normalized text and consent provenance. Do not publish raw database dumps or secrets.
- If a launch check fails, disable CONTRIBUTIONS_ENABLED and ADMIN_ENABLED, redeploy and verify submissions no longer insert. Keep the production database and migrations intact for investigation; schema changes are additive. Return to the recorded prior deployment if needed. Never restore development data over production or delete submissions as a rollback shortcut.

Current status: contribution/admin activation is live on the existing service after PR4. Separate staging/production schemas and restricted roles are verified; the owner reported credential rotation and saved real Turnstile keys privately. Live HTTPS auth/CSRF/logout, invalid-challenge rejection, proxy spoofing and dictionary checks passed. Production contains zero contributions. A human valid-widget submission and visual layout confirmation remain outstanding because browser access was unavailable.

Proxy verification can temporarily enable DEPLOYMENT_PROBE_TOKEN (random secret, at least32 characters). The bearer-protected `/api/v1/deployment-probe` reports topology with no-store; it must return404 without authorization. Never put the token in URLs/logs or print visitor addresses. After verification, set DEPLOYMENT_PROBE_TOKEN to an empty string to disable it and verify404. The owner confirmed password rotation and the intended Render workspace; real Turnstile keys were absent from Render at inspection.

The existing Render dictionary health-check path was retained so a contribution-database outage does not take the independent dictionary offline. Check /api/v1/health separately for contribution readiness. See the launch record in AGENTS.md for exact verified behavior and limitations.
