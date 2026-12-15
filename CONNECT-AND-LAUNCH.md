> Launch status: active at https://openlezgi.org/contribute. See AGENTS.md for verified live checks and the remaining human widget/layout check. Administrator secrets are in the local ignored .env.production-admin file, not this document.

# Connect the deployment services, or finish manually

## Connect services to this assistant

1. In ChatGPT/Codex, open Settings → Plugins (some interfaces label this Apps).
2. Find Render and choose Connect, or Install then Connect if that is the available flow. Authenticate with the account owning the existing openlezgi.org service and select its workspace.
3. Repeat for Neon, using the account owning the OpenLezgi project. Review the requested permissions and complete the provider authorization. Merely adding a plugin does not prove the account is connected.
4. Return to this conversation and say both are connected. Do not paste API keys, passwords or database URLs into chat. Cloudflare widget verification may still require your authenticated browser session if the browser host is unavailable.

Reference: https://help.openai.com/en/articles/20001494-connecting-and-managing-app-accounts-in-chatgpt

## Manual preparation

The tested release is PR https://github.com/openlezgi/web/pull/4, with local checkout `~/Code/OpenLezgiWeb-contribution-release`. CI and33 local tests pass. PR4 is now merged and deployed; the contribution platform is active. These instructions remain as the provisioning/recovery reference. Keep feature flags false while preparing credentials and database.

### 1. Create a clean Neon production database

Open https://console.neon.tech, select the project and create a genuinely empty database named `openlezgi_production`, preferably in an isolated production project/root branch. An ordinary data-cloned branch duplicates development submissions; do not use it as a clean production corpus. A fresh database in the isolated branch is sufficient. Do not overwrite or migrate the existing development database.

From Connect, obtain the OWNER connection URL for this new database privately. It must point to the new database, not neondb/development. On your Mac in fish:

```fish
cd ~/Code/OpenLezgiWeb-contribution-release
npm ci
read --silent --export --prompt-str 'New production OWNER connection URL: ' MIGRATION_DATABASE_URL
npm run db:migrate
```

The read prompt hides the URL and avoids putting it in shell history. The runner applies migrations 001–006; any error means stop and inspect privately. No code path falls back to the current development DATABASE_URL.

### 2. Create restricted runtime and export roles

In the Neon SQL Editor, explicitly select the new production branch/database and run the contents of `operations/production-roles.sql` from this checkout. It creates `openlezgi_runtime` and `openlezgi_export` as restricted NOLOGIN roles, grants only necessary table/view privileges, and writes the production environment marker.

IMPORTANT: Do not use the Console's “Create role” to recreate them. Neon Console/API roles can inherit neon_superuser. SQL-created roles retain ordinary restricted privileges; the application intentionally refuses elevated roles.

Set an independent password for each EXISTING role through a private credential flow. One option is local psql's interactive password command, which avoids typing a password into a SQL statement:

```fish
brew install libpq
/opt/homebrew/opt/libpq/bin/psql "$MIGRATION_DATABASE_URL"
```

Inside psql (not fish):

```sql
\password openlezgi_runtime
\password openlezgi_export
ALTER ROLE openlezgi_runtime LOGIN;
ALTER ROLE openlezgi_export LOGIN;
REVOKE CONNECT, TEMPORARY ON DATABASE openlezgi_production FROM PUBLIC;
GRANT CONNECT ON DATABASE openlezgi_production TO openlezgi_runtime, openlezgi_export;
\q
```

If Neon disallows a provider-managed privilege operation, stop and verify the effective grants rather than granting neon_superuser. Keep the owner credential separate from both new roles. Reset/revoke the previously exposed development credential through its owning Neon account and update development's local secret privately. Then remove the temporary exported owner URL:

```fish
set -e MIGRATION_DATABASE_URL
```

Get the runtime connection URL using `openlezgi_runtime`, the new database and `sslmode=verify-full`. Use the pooled endpoint for the web runtime. Never put the owner or export URL into Render's web-service environment.

References: https://neon.com/docs/manage/roles and https://neon.com/docs/manage/database-access

### 3. Cloudflare widget and production secrets

In https://dash.cloudflare.com → Turnstile, inspect the existing widget or Add widget, choose Managed mode and permit hostname `openlezgi.org`. Keep the secret private. The app sets action `contribution` and verifies both hostname and action. Public sitekey goes to TURNSTILE_SITE_KEY; private secret to TURNSTILE_SECRET_KEY. Do not use Cloudflare's dummy/test keys in production.

Privately generate separate production administrator/session values with:

```fish
npx tsx scripts/generate-admin.ts
```

This prints a new administrator password, its scrypt hash and a session secret to YOUR terminal. Save the password in your password manager. Copy only ADMIN_USERNAME, ADMIN_PASSWORD_HASH and SESSION_SECRET into Render. Generate an independent RATE_LIMIT_SECRET with:

```fish
node -e 'console.log(require("node:crypto").randomBytes(48).toString("hex"))'
```

Do not paste those outputs into chat. Reference: https://developers.cloudflare.com/turnstile/get-started/widget-management/dashboard/

### 4. Prepare the existing Render service

Open https://dashboard.render.com → the EXISTING openlezgi.org web service. Under Environment, set the configuration table from `CONTRIBUTION-DEPLOYMENT.md`, initially keeping CONTRIBUTIONS_ENABLED=false and ADMIN_ENABLED=false. Use “Save only” while preparing. Set NODE_ENV=production, NODE_VERSION=24.14.0, HOST=0.0.0.0, DICTIONARY_ENABLED=true; remove DICTIONARY_DATA_PATH. Let Render supply PORT. Configure all restricted database identity/URL, production secrets and real Turnstile keys before activation.

Build command: `npm ci --include=dev && npm run build && npm prune --omit=dev`. Start command: `npm start`.

Proxy configuration is the remaining infrastructure-specific step: TRUST_PROXY_CIDRS must contain verified trusted proxy addresses/ranges, or TRUST_PROXY_HOPS must match EVERY reachable request path including direct origin. Do not guess 1 or2 from the provider names. Check Render's topology/header handling and verify spoofed XFF does not change the rate identity. A wrong value can break secure cookies or undermine rate limiting. This cannot be established from the local checkout alone.

Reference: https://render.com/docs/configure-environment-variables

### 5. Release, verify and activate

For isolated staging, create a separate Render rehearsal service and empty staging database. Apply the same migrations/grants, then set its deployment_environment marker to staging as the owner. Set NODE_ENV=production, DEPLOYMENT_ENVIRONMENT=staging, TURNSTILE_EXPECTED_HOSTNAME to that service’s exact hostname, and the PRODUCTION_DATABASE_NAME/ROLE values to its isolated staging database/runtime role. Add that hostname to a separate real Turnstile widget. A production marker is refused by the staging configuration. Never reuse production secrets or text in staging. This extra service may have hosting costs; choose the plan deliberately.

After database/proxy/credentials and staging checks are ready, mark PR4 ready and merge. If automatic deployments are enabled, that merge deploys; otherwise use Manual Deploy → Deploy latest commit. First verify the dictionary/policy routes with feature flags false. Then use isolated staging/rehearsal data to verify HTTPS administrator cookies, login/logout/CSRF, request limits, real Turnstile on desktop/mobile and pending-only moderation. A correct real challenge should create pending data only; never submit invented test data into the real training corpus. Test rows must have is_test=true or remain in the isolated rehearsal database.

Once those checks pass, set CONTRIBUTIONS_ENABLED=true, TURNSTILE_ENABLED=true and ADMIN_ENABLED=true and deploy. Startup refuses elevated/wrong roles or missing migrations. Change the readiness path to `/api/v1/health`; separately verify `/api/v1/dictionary/stats`.

Check https://openlezgi.org/contribute, /privacy, /contribute/terms and /admin/login. Verify one real independently authored contribution with consent, moderate it deliberately, and verify a private approved-only export before announcing launch. Never automatically retrain the model on a submission.

If a check fails, restore CONTRIBUTIONS_ENABLED=false and ADMIN_ENABLED=false and redeploy. Preserve the database; do not delete submissions or restore development data as a rollback. Full detail: `CONTRIBUTION-DEPLOYMENT.md`.
