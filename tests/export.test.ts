import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readdir, readFile } from "node:fs/promises";
import { before, after, test } from "node:test";
import { PGlite } from "@electric-sql/pglite";
Object.assign(process.env, { DOTENV_CONFIG_PATH: "/dev/null", NODE_ENV: "test", CONTRIBUTIONS_ENABLED: "true",
    ADMIN_ENABLED: "false", TURNSTILE_ENABLED: "false", DATABASE_URL: "postgresql://unused:unused@127.0.0.1:1/unused" });
const { database } = await import("../src/database/index.js"); assert.ok(database);
const { getApprovedContributions } = await import("../src/services/export.service.js");
const { buildCommunityExport } = await import("../src/services/corpus-export.js");
const { createContribution, DuplicateContributionError, InvalidContributionError } = await import("../src/services/contribution.service.js");
const sql = new PGlite();
before(async () => {
    const dir = new URL("../migrations/", import.meta.url);
    for (const f of (await readdir(dir)).filter(n => n.endsWith(".sql")).sort()) await sql.exec(await readFile(new URL(f,dir),"utf8"));
    database.query = sql.query.bind(sql) as typeof database.query;
});
after(async () => { await database.end(); await sql.close(); });
const input = { sourceLanguage: "en" as const, targetLanguage: "lez" as const, sourceText: "A house.", targetText: "КIвал.", rightsConfirmed: true, trainingConsent: true, consentVersion: "1.0" };

test("normalized reverse/case duplicates and normalized identical pairs are rejected", async () => {
    await createContribution(input, null);
    await assert.rejects(createContribution({ ...input, sourceLanguage: "lez", targetLanguage: "en", sourceText: "КӀвал.", targetText: "a house." }, null), DuplicateContributionError);
    await assert.rejects(createContribution({ ...input, sourceText: "same   words", targetText: "same words" }, null), InvalidContributionError);
    await assert.rejects(createContribution({ ...input, sourceText: "private\u0000text" }, null), InvalidContributionError);
});

test("nonempty export selects only reviewed approved non-test records, deduplicates directions and verifies hashes", async () => {
    assert.equal((await getApprovedContributions()).length, 0);
    await sql.exec("UPDATE contributions SET status='approved',reviewed_at=NOW()");
    await createContribution({ ...input, sourceText: "Pending sentence." }, null);
    const rejected = await createContribution({ ...input, sourceText: "Rejected sentence." }, null);
    await sql.query("UPDATE contributions SET status='rejected',reviewed_at=NOW() WHERE id=$1", [rejected.id]);
    const fixture = await createContribution({ ...input, sourceText: "Test-only sentence." }, null);
    await sql.query("UPDATE contributions SET status='approved',reviewed_at=NOW(),is_test=TRUE WHERE id=$1", [fixture.id]);
    const unreviewed = await createContribution({ ...input, sourceText: "Approved without review." }, null);
    await sql.query("UPDATE contributions SET status='approved' WHERE id=$1", [unreviewed.id]);
    const records = await getApprovedContributions(); assert.equal(records.length, 1);
    const reverse = { ...records[0], sourceLanguage: records[0].targetLanguage, targetLanguage: records[0].sourceLanguage,
        sourceText: records[0].targetText, targetText: records[0].sourceText };
    const exported = buildCommunityExport([...records,reverse], "2026-12-15T00:00:00.000Z");
    assert.equal(exported.manifest.statistics.uniquePairs, 1);
    assert.equal(exported.manifest.statistics.duplicates, 1);
    assert.equal(exported.manifest.statistics.translationExamples, 2);
    for (const [name,data] of [["pairs.jsonl",exported.pairData],["translations.jsonl",exported.translationData]] as const) {
        assert.equal(exported.manifest.files[name].sha256, createHash("sha256").update(data).digest("hex"));
        assert.doesNotMatch(data, /Pending|Rejected|Test-only|without review|turnstile|token_hash/);
    }
    assert.match(exported.pairData, /КӀвал/);
    const translations = exported.translationData.trim().split("\n").map(l => JSON.parse(l));
    assert.equal(translations[0].pairId,translations[1].pairId);
    assert.equal(translations[0].sourceText,translations[1].targetText);
    assert.equal(exported.manifest.license,"CC0-1.0");
    assert.equal(buildCommunityExport([], "2026-12-15T00:00:00Z").pairData, "");
});
