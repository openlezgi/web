import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { once } from "node:events";
import { after, test } from "node:test";
import type { AddressInfo } from "node:net";

const settings = {
    DOTENV_CONFIG_PATH: "/dev/null",
    NODE_ENV: "production",
    HOST: "0.0.0.0",
    CONTRIBUTIONS_ENABLED: "false",
    ADMIN_ENABLED: "false",
    TURNSTILE_ENABLED: "false"
};

Object.assign(process.env, settings);
for (const name of ["DICTIONARY_DATA_PATH", "DICTIONARY_ENABLED", "ADMIN_PASSWORD_HASH", "SESSION_SECRET"]) {
    delete process.env[name];
}

const { initializeDictionary } = await import("../src/services/dictionary.service.js");
const { default: app } = await import("../src/app.js");
initializeDictionary();
const server = app.listen(0, "127.0.0.1");
await once(server, "listening");
const origin = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
const api = `${origin}/api/v1/dictionary`;

after(() => new Promise<void>((resolve, reject) => {
    server.close(error => error ? reject(error) : resolve());
}));

test("the public dictionary searches the approved ShareAlike data", async () => {
    const response = await fetch(`${api}/search?q=eye&field=gloss`);
    assert.equal(response.status, 200);
    const { data } = await response.json();
    const result = data.find((entry: { word: string; provenance: { sourceId: string }[] }) =>
        entry.word === "вил" && entry.provenance[0]?.sourceId === "northeuralex");
    assert.ok(result);
    const [record] = result.provenance;
    assert.equal(record.sourceVersionId, "northeuralex-a08f4e0bcf82b295");
    assert.equal(record.originalRecordId, "lez-1_eye-1");
    assert.equal(record.source.license, "CC-BY-SA-4.0");
    assert.equal(record.source.licenseUrl, "https://creativecommons.org/licenses/by-sa/4.0/");
    assert.match(record.source.licenseEvidenceUrl, /issues\/16#issuecomment-/);

    const concept = await fetch(`${api}/concepts/${encodeURIComponent(result.conceptId)}`);
    assert.equal(concept.status, 200);
    const resultData = (await concept.json()).data;
    assert.deepEqual(
        new Set(resultData.concept.variants.map((variant: typeof result) => variant.provenance[0].source.license)),
        new Set(["CC-BY-4.0", "CC-BY-SA-4.0"])
    );
    assert.ok(resultData.words.every((word: typeof result) =>
        word.provenance.every((p: typeof record) => p.source.license)));

    const { data: sources } = await (await fetch(`${api}/sources`)).json();
    assert.deepEqual(sources.map((item: typeof record.source) => item.sourceId), ["northeuralex", "ids"]);
});

test("dictionary pages give visible attribution and review status", async () => {
    const page = await fetch(`${origin}/dictionary?q=eye&field=gloss`);
    assert.equal(page.status, 200);
    const html = await page.text();
    assert.match(html, /NorthEuraLex/);
    assert.match(html, /CC-BY-SA-4\.0/);
    assert.match(html, /lez-1_eye-1/);
    assert.match(html, /Imported · Unverified/);
    const sources = await (await fetch(`${origin}/dictionary/sources`)).text();
    assert.match(sources, /Intercontinental Dictionary Series/);
    assert.match(sources, /CC-BY-SA-4.0/);
    const attribution = await fetch(`${origin}/dictionary/attribution`);
    assert.equal(attribution.status, 200);
    assert.match(await attribution.text(), /normalized orthography/);
});

test("production rejects a local development data override", () => {
    execFileSync(process.execPath, ["--import", "tsx", "--input-type=module", "-e", `
        import assert from "node:assert/strict";
        import { initializeDictionary } from "./src/services/dictionary.service.ts";
        assert.throws(initializeDictionary, /loopback development/);
    `], {
        cwd: new URL("../", import.meta.url),
        env: { ...settings, DICTIONARY_DATA_PATH: "/unused/private-dataset.json" }
    });
});

async function search(query: Record<string, string>) {
    const response = await fetch(`${api}/search?${new URLSearchParams(query)}`);
    assert.equal(response.status, 200);
    assert.ok(response.headers.has("ratelimit"));
    return response.json();
}

test("search modes, palochka, gloss language, and pagination work", async () => {
    for (const [mode, q] of [["exact", "пIуз"], ["exact", "пӏуз"], ["prefix", "пIу"], ["contains", "уз"]]) {
        const result = await search({ q, mode, limit: "200" });
        assert.ok(result.data.some((entry: { word: string }) => entry.word === "пӀуз"), mode);
    }
    const gloss = await search({ q: "eye", field: "gloss", glossLanguage: "en" });
    assert.ok(gloss.data.length > 0);
    const q = { q: "а", mode: "contains", variety: "lez-quba", limit: "2" };
    const first = await search(q);
    const second = await search({ ...q, offset: "2" });
    assert.equal(first.meta.total, second.meta.total);
    assert.ok(first.meta.total > 4);
    assert.equal(first.data.length, 2);
    assert.ok(first.data.every((entry: { language: { varietyId: string } }) => entry.language.varietyId === "lez-quba"));
    assert.notEqual(first.data[0].candidateId, second.data[0].candidateId);
    const stats = await (await fetch(`${api}/stats`)).json();
    assert.equal(stats.data.observations, 5726);
    assert.deepEqual(stats.data.glossLanguages, ["en"]);
});

test("invalid searches are rejected and the blank form remains available", async () => {
    for (const path of [
        "/search", "/search?q=%20", "/search?q=вил&mode=unknown",
        "/search?q=eye&field=gloss&glossLanguage=ru",
        "/search?q=вил&limit=201", "/search?q=вил&offset=-1",
        `/search?q=${"a".repeat(201)}`
    ]) {
        const response = await fetch(api + path);
        assert.equal(response.status, 400, path);
        await response.body?.cancel();
    }
    const empty = await fetch(`${origin}/dictionary`);
    assert.equal(empty.status, 200);
    assert.match(await empty.text(), /type="search"/);
    const invalid = await fetch(`${origin}/dictionary?q=вил&mode=unknown`);
    assert.equal(invalid.status, 400);
    await invalid.body?.cancel();
});

test("missing data returns 503 without disabling the rest of the site", async () => {
    initializeDictionary(new URL("./missing-dictionary-bundles/", import.meta.url));
    try {
        const [searchResponse, page, health] = await Promise.all([
            fetch(`${api}/search?q=вил`), fetch(`${origin}/dictionary`), fetch(`${origin}/api/v1/status`)
        ]);
        assert.equal(searchResponse.status, 503);
        assert.equal((await searchResponse.json()).error.code, "DICTIONARY_UNAVAILABLE");
        assert.equal(page.status, 503);
        assert.match(await page.text(), /Dictionary temporarily unavailable/);
        assert.equal(health.status, 200);
        await health.body?.cancel();
    } finally {
        initializeDictionary();
    }
});

test("the dictionary enforces its API request budget", async () => {
    let rejected = false;
    for (let batch = 0; batch < 16 && !rejected; batch++) {
        const responses = await Promise.all(Array.from({ length: 20 }, () => fetch(`${api}/stats`)));
        for (const response of responses) {
            if (response.status === 429) {
                assert.ok(response.headers.has("retry-after"));
                assert.equal((await response.json()).error.code, "DICTIONARY_RATE_LIMIT");
                rejected = true;
            } else {
                assert.equal(response.status, 200);
                await response.body?.cancel();
            }
        }
    }
    assert.equal(rejected, true);
});
