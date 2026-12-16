import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { once } from "node:events";
import { readdir, readFile } from "node:fs/promises";
import { after, before, test } from "node:test";
import type { Server } from "node:http";
import { PGlite } from "@electric-sql/pglite";

// Load the application with a synthetic config and intercept its pool before
// the first request. The suite never connects to an external database.
Object.assign(process.env, {
    DOTENV_CONFIG_PATH: "/dev/null",
    NODE_ENV: "production",
    PRODUCTION_DATABASE_NAME: "unused", PRODUCTION_DATABASE_ROLE: "unused",
    RATE_LIMIT_SECRET: "synthetic-rate-limit-secret-local-tests-only",
    DATABASE_URL: "postgresql://unused:unused@127.0.0.1:1/unused",
    CONTRIBUTIONS_ENABLED: "true",
    ADMIN_ENABLED: "false",
    DICTIONARY_ENABLED: "false",
    TRUST_PROXY_HOPS: "1",
    TURNSTILE_ENABLED: "true",
    TURNSTILE_SITE_KEY: "site-key-for-tests",
    TURNSTILE_SECRET_KEY: "secret-for-tests"
});
delete process.env.ADMIN_PASSWORD_HASH;
delete process.env.SESSION_SECRET;

const { default: app } = await import("../src/app.js");
const { database } = await import("../src/database/index.js");
assert.ok(database);

const sql = new PGlite();
const localFetch = globalThis.fetch;
const validChallenge = {
    success: true,
    hostname: "openlezgi.org",
    action: "contribution"
};
const contribution = {
    sourceLanguage: "en",
    targetLanguage: "lez",
    sourceText: "A test sentence.",
    targetText: "ЧӀал.",
    rightsConfirmed: true,
    trainingConsent: true,
    consentVersion: "1.0"
};

let server: Server;
let origin: string;
let siteverifyCalls = 0;
let siteverifyResponse = (): Response => Response.json(validChallenge);

before(async () => {
    const migrations = new URL("../migrations/", import.meta.url);
    const files = await readdir(migrations);

    for (const file of files.filter(name => name.endsWith(".sql")).sort()) {
        await sql.exec(await readFile(new URL(file, migrations), "utf8"));
    }

    database.query = sql.query.bind(sql) as typeof database.query;

    globalThis.fetch = async (url, options) => {
        assert.equal(url, "https://challenges.cloudflare.com/turnstile/v0/siteverify");
        assert.equal(options?.method, "POST");
        assert.equal(options?.redirect, "error");
        assert.ok(options?.signal instanceof AbortSignal);
        const body = JSON.parse(String(options?.body));
        assert.deepEqual(Object.keys(body).sort(), ["response", "secret"]);
        assert.ok(typeof body.response === "string" && body.response.length > 0);
        siteverifyCalls++;
        return siteverifyResponse();
    };

    server = app.listen(0, "127.0.0.1");
    await once(server, "listening");
    const address = server.address();
    assert.ok(address && typeof address === "object");
    origin = `http://127.0.0.1:${address.port}`;
});

after(async () => {
    globalThis.fetch = localFetch;
    if (server) {
        await new Promise<void>((resolve, reject) => {
            server.close(error => error ? reject(error) : resolve());
        });
    }
    await database.end();
    await sql.close();
});

function post(body: object | string, contentType = "application/json") {
    return localFetch(`${origin}/api/v1/contributions`, {
        method: "POST",
        headers: { "Content-Type": contentType },
        body: typeof body === "string" ? body : JSON.stringify(body)
    });
}

async function countContributions(): Promise<number> {
    const result = await sql.query<{ count: number }>(
        "SELECT COUNT(*)::int AS count FROM contributions"
    );
    return result.rows[0].count;
}

test("renders the widget and grants CSP access on the contribution page only", async () => {
    const response = await localFetch(`${origin}/contribute`);
    assert.equal(response.status, 200);
    const csp = response.headers.get("content-security-policy");
    assert.match(csp ?? "", /script-src 'self' https:\/\/challenges\.cloudflare\.com/);
    assert.match(csp ?? "", /frame-src https:\/\/challenges\.cloudflare\.com/);

    const html = await response.text();
    assert.match(html, /data-site-key="site-key-for-tests"/);
    assert.match(html, /data-action="contribution"/);
    assert.match(html, /src="https:\/\/challenges\.cloudflare\.com\/turnstile\/v0\/api\.js\?render=explicit"/);
    assert.match(html, /id="submit-contribution"\s+class="button"\s+disabled/);
    assert.doesNotMatch(html, /secret-for-tests/);

    const home = await localFetch(origin);
    assert.doesNotMatch(home.headers.get("content-security-policy") ?? "", /challenges\.cloudflare\.com/);
    await home.body?.cancel();
});

test("rejects missing tokens, invalid consent and incorrect languages before Siteverify", async () => {
    const calls = siteverifyCalls;
    const start = await countContributions();

    const missing = await post(contribution);
    assert.equal(missing.status, 400);
    assert.equal((await missing.json()).error.code, "TURNSTILE_INVALID");

    for (const overrides of [
        { rightsConfirmed: false },
        { trainingConsent: false },
        { consentVersion: "old" },
        { targetLanguage: "ru" }
    ]) {
        const response = await post({ ...contribution, ...overrides, turnstileToken: "test" });
        assert.equal(response.status, 400);
        assert.equal((await response.json()).error.code, "INVALID_CONTRIBUTION");
    }
    assert.equal(siteverifyCalls, calls);
    assert.equal(await countContributions(), start);
});

test("applies the route's 16 KB parser and keeps request bodies out of logs", async t => {
    const logger = t.mock.method(console, "error", () => {});
    const calls = siteverifyCalls;
    const start = await countContributions();

    const oversized = await post({ ...contribution, sourceText: "a".repeat(17_000) });
    assert.equal(oversized.status, 413);
    assert.equal((await oversized.json()).error.message, "Request body is too large.");

    const malformed = await post('{"sourceText":"private fixture"');
    assert.equal(malformed.status, 400);
    assert.doesNotMatch(await malformed.text(), /private fixture/);

    const nonJson = await post("sourceText=example", "application/x-www-form-urlencoded");
    assert.equal(nonJson.status, 415);
    await nonJson.body?.cancel();

    assert.equal(logger.mock.callCount(), 0);
    assert.equal(siteverifyCalls, calls);
    assert.equal(await countContributions(), start);
});

test("rejects unsuccessful, expired and mismatched Siteverify responses", async () => {
    const start = await countContributions();
    for (const challenge of [
        { success: false, "error-codes": ["invalid-input-response"] },
        { success: false, "error-codes": ["timeout-or-duplicate"] },
        { ...validChallenge, hostname: "example.test" },
        { ...validChallenge, action: "unrelated" },
        { success: true }
    ]) {
        siteverifyResponse = () => Response.json(challenge);
        const response = await post({ ...contribution, turnstileToken: "rejected" });
        assert.equal(response.status, 400);
        assert.equal((await response.json()).error.code, "TURNSTILE_INVALID");
    }
    assert.equal(await countContributions(), start);
});

test("fails closed when Siteverify is unavailable", async () => {
    const start = await countContributions();
    for (const respond of [
        () => new Response(null, { status: 502 }),
        () => new Response("not json"),
        () => Response.json({ success: "unknown" }),
        () => Response.json({ success: false, "error-codes": ["internal-error"] }),
        () => { throw new DOMException("Verification timed out", "TimeoutError"); }
    ]) {
        siteverifyResponse = respond;
        const response = await post({ ...contribution, turnstileToken: "unverified" });
        assert.equal(response.status, 503);
        assert.equal((await response.json()).error.code, "TURNSTILE_UNAVAILABLE");
    }
    assert.equal(await countContributions(), start);
});

test("stores one pending contribution for a valid token and keeps text deduplication", async () => {
    siteverifyResponse = () => Response.json(validChallenge);
    const start = await countContributions();
    const response = await post({ ...contribution, turnstileToken: "valid-token" });
    assert.equal(response.status, 201);
    const { data } = await response.json();
    assert.equal(data.status, "pending");
    assert.equal(data.license, "CC0-1.0");
    assert.equal(await countContributions(), start + 1);

    const result = await sql.query<{ digest_bytes: number }>(
        "SELECT octet_length(turnstile_token_hash) AS digest_bytes FROM contributions WHERE id = $1",
        [data.id]
    );
    assert.equal(result.rows[0].digest_bytes, 32);
    assert.ok(!("turnstileToken" in data));
    assert.ok(!("turnstile_token_hash" in data));

    const duplicate = await post({ ...contribution, turnstileToken: "different-valid-token" });
    assert.equal(duplicate.status, 409);
    assert.equal((await duplicate.json()).error.code, "DUPLICATE_CONTRIBUTION");
    assert.equal(await countContributions(), start + 1);
});

test("accepts at most one contribution if Siteverify approves the same token twice", async () => {
    siteverifyResponse = () => Response.json(validChallenge);
    const start = await countContributions();
    const responses = await Promise.all([
        post({ ...contribution, sourceText: "One new sentence.", turnstileToken: "single-use" }),
        post({ ...contribution, sourceText: "Another new sentence.", turnstileToken: "single-use" })
    ]);

    assert.deepEqual(responses.map(response => response.status).sort(), [201, 409]);
    for (const response of responses) {
        const body = await response.json();
        if (response.status === 409) {
            assert.equal(body.error.code, "TURNSTILE_ALREADY_USED");
        }
    }
    assert.equal(await countContributions(), start + 1);
});

test("production Turnstile accepts both first-party domains and rejects lookalikes", async () => {
    const { verifyTurnstile } = await import("../src/services/turnstile.service.js");
    try {
        for (const hostname of ["openlezgi.org", "www.openlezgi.org"]) {
            siteverifyResponse = () => Response.json({ ...validChallenge, hostname });
            assert.equal(await verifyTurnstile("hostname-fixture"), "valid");
        }
        for (const hostname of ["evil.openlezgi.org", "www.openlezgi.org.example.com", "example.com"]) {
            siteverifyResponse = () => Response.json({ ...validChallenge, hostname });
            assert.equal(await verifyTurnstile("hostname-fixture"), "invalid");
        }
    } finally {
        siteverifyResponse = () => Response.json(validChallenge);
    }
});

test("production startup requires Turnstile and rejects dummy keys", () => {
    execFileSync(process.execPath, [
        "--import", "tsx", "--input-type=module", "-e",
        `
        import assert from "node:assert/strict";
        let attempt = 0;
        const readConfig = () => import("./src/config/env.ts?attempt=" + (++attempt));

        process.env.TURNSTILE_ENABLED = "true";
        process.env.TURNSTILE_EXPECTED_HOSTNAME = "staging.openlezgi.org";
        await assert.rejects(readConfig(), /hostname must be openlezgi.org/);
        process.env.TURNSTILE_EXPECTED_HOSTNAME = "openlezgi.org";
        process.env.TURNSTILE_ENABLED = "false";
        await assert.rejects(readConfig(), /require Turnstile/);
        process.env.TURNSTILE_ENABLED = "true";

        // Cloudflare's published dummy site keys and secret keys.
        for (const key of [
            "1x00000000000000000000AA", "2x00000000000000000000AB",
            "1x00000000000000000000BB", "2x00000000000000000000BB",
            "3x00000000000000000000FF"
        ]) {
            process.env.TURNSTILE_SITE_KEY = " " + key + " ";
            await assert.rejects(readConfig(), /test keys are forbidden/);
        }
        process.env.TURNSTILE_SITE_KEY = "site-key-for-tests";
        for (const prefix of ["0", "1", "2", "3"]) {
            process.env.TURNSTILE_SECRET_KEY = prefix + "x" + "0".repeat(31) + "AA";
            await assert.rejects(readConfig(), /test keys are forbidden/);
        }
        process.env.TURNSTILE_SECRET_KEY = "secret-for-tests";
        delete process.env.DATABASE_URL;
        await assert.rejects(readConfig(), /require a database/);

        process.env.NODE_ENV = "development";
        process.env.TURNSTILE_SITE_KEY = "1x00000000000000000000AA";
        process.env.TURNSTILE_SECRET_KEY = "1x0000000000000000000000000000000AA";
        const { env } = await readConfig();
        assert.equal(env.TURNSTILE_ENABLED, true);
        `
    ], {
        cwd: new URL("../", import.meta.url),
        env: {
            DOTENV_CONFIG_PATH: "/dev/null",
            NODE_ENV: "production",
    PRODUCTION_DATABASE_NAME: "unused", PRODUCTION_DATABASE_ROLE: "unused",
    RATE_LIMIT_SECRET: "synthetic-rate-limit-secret-local-tests-only",
            DATABASE_URL: "postgresql://unused:unused@127.0.0.1:1/unused",
            CONTRIBUTIONS_ENABLED: "true",
            TRUST_PROXY_HOPS: "1",
            TURNSTILE_SITE_KEY: "site-key-for-tests",
            TURNSTILE_SECRET_KEY: "secret-for-tests"
        }
    });
});

test("terms and privacy disclose licensing, contact and providers without analytics", async () => {
    for (const path of ["/privacy", "/contribute/terms"]) {
        const response = await localFetch(origin + path); assert.equal(response.status,200);
        const html = await response.text(); assert.match(html,/openlezgi@gmail.com/);
        assert.doesNotMatch(html,/cloud\.umami\.is\/script/);
    }
    const response = await localFetch(origin + "/contribute");
    const html = await response.text(); assert.doesNotMatch(html,/Kubachi|lez-kubachi|cloud\.umami\.is\/script/);
    assert.match(html,/href="\/privacy"/); assert.match(html,/href="\/contribute\/terms"/);
});

test("readiness fails closed during database outages", async () => {
    const query = database.query;
    database.query = (() => Promise.reject(new Error("synthetic outage"))) as typeof database.query;
    try {
        const response = await localFetch(origin + "/api/v1/health"); assert.equal(response.status,503);
        assert.deepEqual(await response.json(), {status:"unavailable"});
    } finally { database.query = query; }
    assert.equal((await localFetch(origin + "/api/v1/health")).status,200);
});

test("contribution statistics have a request budget", async () => {
    for (let i=0; i<61; i++) {
        const response = await localFetch(origin + "/api/v1/contributions/stats");
        assert.equal(response.status,i<60?200:429); await response.body?.cancel();
    }
});


test("staging verifies its exact hostname without weakening production", async () => {
    const { env } = await import("../src/config/env.js");
    const { verifyTurnstile } = await import("../src/services/turnstile.service.js");
    const before = env.TURNSTILE_EXPECTED_HOSTNAME;
    env.DEPLOYMENT_ENVIRONMENT = "staging";
    env.TURNSTILE_EXPECTED_HOSTNAME = "staging.openlezgi.org";
    try {
        siteverifyResponse = () => Response.json(validChallenge);
        assert.equal(await verifyTurnstile("stage-token"),"invalid");
        siteverifyResponse = () => Response.json({...validChallenge,hostname:"staging.openlezgi.org"});
        assert.equal(await verifyTurnstile("stage-token"),"valid");
    } finally { env.TURNSTILE_EXPECTED_HOSTNAME = before;env.DEPLOYMENT_ENVIRONMENT = "production"; }
});
