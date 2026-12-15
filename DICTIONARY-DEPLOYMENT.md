# OpenLezgi public dictionary release

The dictionary-only release is prepared in `~/Code/OpenLezgiWeb-dictionary-release` on the web Git baseline `75c2848`. The release uses the existing public search engine from `@openlezgi/data@0.1.0`. Its npm package contains code and declarations. Both approved production data bundles are included in the web release under `vendor/`, so Render does not need the separate OpenLezgi checkout. No npm release is required.

The rendered dictionary contains 5,726 imported observations and 7,502 candidates. IDS contributes 4,621 observations under CC BY 4.0, including Lezgian, Mikrakh and Quba. NorthEuraLex contributes 1,105 under CC BY-SA 4.0 International. Source-scoped concepts without a Concepticon mapping are included. Matching Concepticon IDs allow unified lookup while API responses preserve source-specific concept variants. The public dictionary currently has no community-verified entries. See the [IDS license notice](https://ids.clld.org/contributions/64), [NorthEuraLex license notice](https://github.com/evolaemp/northeuralex_website#licence), and [Robert Forkel’s response](https://github.com/lexibank/northeuralex/issues/16#issuecomment-7693213238).

## Local production check

Run in fish on Node 24.14.0:

```fish
cd ~/Code/OpenLezgiWeb-dictionary-release
npm ci --include=dev
npm run check
npm test
npm run build
env -u DICTIONARY_DATA_PATH DOTENV_CONFIG_PATH=/dev/null NODE_ENV=production HOST=127.0.0.1 PORT=3636 DICTIONARY_ENABLED=true npm start
```

Open `http://127.0.0.1:3636/dictionary` and `http://127.0.0.1:3636/dictionary/sources`. The health endpoint below also checks that the approved dictionaries loaded successfully.

```fish
curl -fsS http://127.0.0.1:3636/api/v1/dictionary/stats
curl -fsSG http://127.0.0.1:3636/api/v1/dictionary/search --data-urlencode 'q=пIуз'
curl -fsSG http://127.0.0.1:3636/api/v1/dictionary/search --data-urlencode 'q=eye' --data-urlencode 'field=gloss' --data-urlencode 'glossLanguage=en'
curl -fsSG http://127.0.0.1:3636/api/v1/dictionary/search --data-urlencode 'q=а' --data-urlencode 'mode=contains' --data-urlencode 'variety=lez-quba' --data-urlencode 'limit=2' --data-urlencode 'offset=2'
```

## Render deployment after owner approval

1. In the prepared worktree, review and commit the dictionary release branch. The files below are limited to the isolated release. The active development working tree contains separate changes for contributions and administration.

   ```fish
   cd ~/Code/OpenLezgiWeb-dictionary-release
   git fetch origin
   git switch -c release/public-dictionary
   git add .env.example AGENTS.md DICTIONARY-DEPLOYMENT.md package.json package-lock.json src/config/dictionary-sources.ts src/config/env.ts src/routes/api.ts src/routes/dictionary.api.ts src/routes/web.ts src/services/dictionary.service.ts views/pages/dictionary.ejs views/pages/dictionary-sources.ejs views/pages/docs.ejs tests/dictionary.test.ts vendor/ids vendor/northeuralex
   git diff --cached --check
   git diff --cached --stat
   git commit -m "Enable the public OpenLezgi dictionary"
   git rebase origin/main
   npm ci --include=dev && npm run check && npm test && npm run build
   git push -u origin release/public-dictionary
   gh pr create --base main --head release/public-dictionary --title "Enable the public OpenLezgi dictionary" --body "Serve the approved IDS and NorthEuraLex dictionary bundles with source attribution and public search."
   ```

2. Confirm the linked repository is `openlezgi/web` and the existing service uses `main`. Record the currently deployed commit and the previous settings. If Render automatically deploys on merge, prepare its settings and merge only when authorized. Use the existing service, custom domain and service-provided port.

   | Render setting | Value |
   |---|---|
   | Build command | `npm ci --include=dev && npm run build` |
   | Start command | `npm start` |
   | `NODE_ENV` | `production` |
   | `NODE_VERSION` | `24.14.0` |
   | `HOST` | `0.0.0.0` |
   | `DICTIONARY_ENABLED` | `true` |
   | `DICTIONARY_DATA_PATH` | Remove this override if set. The deployed app loads the versioned bundles relative to its own files. |

3. Merge the approved PR. If automatic deployment is off, use **Manual Deploy → Deploy latest commit**. After the first successful deploy, set the health check path to `/api/v1/dictionary/stats`. A missing or invalid bundle causes dictionary endpoints to return 503 while the general site remains available. [Render web service settings](https://render.com/docs/web-services) · [Render health checks](https://render.com/docs/health-checks)

4. Repeat the local smoke requests with `https://openlezgi.org` and confirm the source page shows both licenses and a search response includes record IDs and license metadata. Check the request budget through the deployed proxy. The application counts requests by Express's directly observed peer without trusting client-supplied forwarded headers, so traffic can share a quota behind a proxy. The dictionary code adds no new contribution or admin routes. No production database changes are needed.

5. To roll back, restore the previous health check path before using Render’s rollback to the previously recorded deployment. Restore previous environment values if they were changed for this release. [Render rollback instructions](https://render.com/docs/rollbacks)
