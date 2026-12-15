# Public dictionary bundles

OpenLezgiWeb software is ISC. NorthEuraLex data is CC BY-SA 4.0 International and the separate IDS data is CC BY 4.0 International. The bundles preserve their distinct source versions, attribution and redistribution terms.

Generate the IDS export in OpenLezgi with `npm run lexical:export` and the NorthEuraLex export with `npm run lexical:export -- --sharealike`. Copy each manifest and attribution to the corresponding web vendor directory. Compress each exact `dataset.json` with `gzip -n -c` to create `dataset.json.gz`. The manifest checksum covers the decompressed bytes. Review any revision change against the pinned source metadata in the web app and rerun the tests.
