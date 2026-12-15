import { mkdir, writeFile, mkdtemp, rename, rm } from "node:fs/promises";
import { resolve, join } from "node:path";
import pg from "pg";
import { database } from "../src/database/index.js";
import { getApprovedContributions } from "../src/services/export.service.js";
import { buildCommunityExport } from "../src/services/corpus-export.js";

let stage: string | undefined;
const exportDatabase = process.env.EXPORT_DATABASE_URL
    ? new pg.Pool({ connectionString: process.env.EXPORT_DATABASE_URL }) : undefined;
try {
    const exportedAt = new Date().toISOString();
    const { pairData, translationData, manifest } = buildCommunityExport(await getApprovedContributions(exportDatabase), exportedAt);
    const parent = resolve(process.argv[2] ?? "exports/community");
    const output = join(parent, manifest.version);
    await mkdir(parent, { recursive: true });
    stage = await mkdtemp(join(parent, ".exporting-"));
    await writeFile(join(stage, "pairs.jsonl"), pairData);
    await writeFile(join(stage, "translations.jsonl"), translationData);
    await writeFile(join(stage, "manifest.json"), JSON.stringify(manifest, null, 2) + "\n");
    await writeFile(join(stage, "LICENSE"), "CC0 1.0 Universal\nhttps://creativecommons.org/publicdomain/zero/1.0/\n");
    await rename(stage, output); stage = undefined;
    console.log(`Exported ${manifest.statistics.uniquePairs} pairs to ${output}`);
} catch {
    console.error("Community export failed. No complete snapshot was published."); process.exitCode = 1;
} finally {
    if (stage) await rm(stage, { recursive: true, force: true });
    await exportDatabase?.end();
    await database?.end();
}
