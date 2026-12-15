# Contribution security assessment — 2026-12-15

Owner authorized completion and launch. Production activation remains pending verified infrastructure access. Local tests use synthetic credentials and disposable in-memory PostgreSQL; no persistent database, production setting or translation experiment was modified.

## Completed milestone: administrator authentication and request handling

- Production administrator requests require HTTPS as determined through Express's configured proxy boundary.
- Successful login regenerates the session ID and CSRF token. Cookies are Secure in production, HttpOnly, SameSite=Strict, scoped to /admin and omit Domain.
- Authenticated sessions now require a credential fingerprint and login timestamp: eight hours is an absolute maximum, independent of the session store's sliding expiry. Changing administrator username/password invalidates existing authenticated sessions on subsequent requests. Older sessions must sign in again.
- Login requires a session-bound CSRF token. Moderation and logout require authentication and CSRF. Logout destroys the server session. GET requests do not perform moderation/logout.
- Login's 5-per-15-minute failed-attempt limit precedes form parsing; forms are limited to 16 KB. Non-login mutations authenticate before parsing. Disabled administration rejects requests before session storage or body parsing.
- Administrator responses are no-store. Stored contribution text is escaped by templates. Pending-only atomic UPDATE prevents competing/repeated moderation.
- Session-store and idle database errors log generic messages rather than driver errors that could expose connection details.

Regression tests cover cookies through a simulated HTTPS proxy, unauthorized access, missing/wrong CSRF, session fixation, logout, changed credentials, absolute expiry, stored markup, competing reviews, and spoofed leftmost X-Forwarded-For values under the one-hop fixture. Existing Turnstile and dictionary tests also pass.

## Turnstile: existing implementation verified locally

Production startup requires real keys, configured database and nonzero proxy hops when contributions are enabled. Siteverify uses a five-second timeout and fails closed; successful production responses require openlezgi.org hostname and contribution action. Tokens are never stored raw; real token digests have a database uniqueness constraint. Inserted contributions remain pending. Local tests cover invalid/expired responses, upstream failures, hostname/action mismatch, duplicate token races and contribution deduplication.

## Second milestone: launch preparation

- Production IP limits now share PostgreSQL counters across replicas/restarts, with keyed hashes rather than stored raw IPs. Expired records are removed in bounded batches. Login/submission failures remain closed if storage fails. Statistics have their own request budget and a short aggregate cache.
- Optional trusted-proxy IP/CIDR configuration handles varying chain lengths; unrestricted CIDRs are rejected. Live ranges and header behavior still require verification.
- Startup checks require the declared database/role, verified TLS, a production marker, no elevated memberships/table ownership/schema creation, and the current schema. Restricted runtime/export grants are tested against PostgreSQL roles.
- Canonical uniqueness detects reversed/case duplicate pairs. Normalized identical, corrupt/control-containing and oversized text is rejected. Dialect is an optional moderated description.
- Test records are explicitly excluded from the approved-only export view. Nonempty export tests verify consent/review filtering, normalized palochka, reverse deduplication and checksums. Export publication uses a temporary directory followed by rename.
- Privacy and CC0 contribution terms are public routes with contact openlezgi@gmail.com. Policy/contribution/admin pages omit analytics. Software, imported dictionary and community licenses remain separate.

## Live activation and remaining human checks

PR4 deployed and contribution/admin flags are active. Read the launch record in AGENTS.md. Production uses the new empty isolated database and restricted roles, owner-credential rotation was confirmed by the owner, proxy spoofing checks passed on both canonical/direct-origin paths, real Siteverify rejected invalid challenges without an insert, and real HTTPS administrator sessions/CSRF/logout worked. The temporary probe is disabled. Production had zero contribution records after checks.

A separate live staging database exercised submission/moderation with stubbed Siteverify and a nonempty restricted export; its fixture is marked test and excluded from export. No test fixture was inserted into production. A human-completed valid widget submission and current mobile/desktop visual confirmation remain outstanding; browser access was unavailable. Do not claim these checks passed.

## Validation

`npm test` (33 tests), `npm run check`, `npm run build`. `npm audit --omit=dev` reports zero known runtime vulnerabilities at assessment time; this does not establish application security. All checks must remain green after subsequent milestones.

Sources: [Express proxy trust](https://expressjs.com/guide/behind-proxies/) explains different-length path risks; [express-session](https://expressjs.com/en/resources/middleware/session/) documents secure cookies, proxy handling and session expiry behavior.
