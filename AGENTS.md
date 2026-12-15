# OpenLezgiWeb dictionary release

This worktree is based on the deployed website's Git baseline. Keep the public dictionary release focused. Read the parent OpenLezgi ecosystem instructions in `../AGENTS.md`.

- The public dictionary loads the separate approved IDS and NorthEuraLex bundles from `vendor/`. Keep the source licenses, manifests, attribution and checksums with their data. The software license is ISC.
- Production uses the bundled data. `DICTIONARY_DATA_PATH` is only a local loopback development override. `DICTIONARY_ENABLED=false` disables search. Contributions and administration belong to a separate development workstream.
- Run `npm ci --include=dev`, `npm run check`, `npm test` and `npm run build` before release. See `DICTIONARY-DEPLOYMENT.md` for the Render settings and production smoke checks. Obtain the owner's approval before publishing or deploying.
