import assert from "node:assert/strict";
import { scryptSync } from "node:crypto";
import { once } from "node:events";
import { readdir, readFile } from "node:fs/promises";
import { after, before, test } from "node:test";
import type { Server } from "node:http";
import { PGlite } from "@electric-sql/pglite";

const password = "synthetic-test-password";
const salt = "0123456789abcdef0123456789abcdef";
Object.assign(process.env, {
    DOTENV_CONFIG_PATH: "/dev/null", NODE_ENV: "production",
    PRODUCTION_DATABASE_NAME: "unused", PRODUCTION_DATABASE_ROLE: "unused",
    RATE_LIMIT_SECRET: "synthetic-rate-limit-secret-local-tests-only",
    DATABASE_URL: "postgresql://unused:unused@127.0.0.1:1/unused",
    CONTRIBUTIONS_ENABLED: "true", ADMIN_ENABLED: "true", DICTIONARY_ENABLED: "false",
    ADMIN_USERNAME: "test-admin", ADMIN_PASSWORD_HASH: `${salt}:${scryptSync(password, salt, 64).toString("hex")}`,
    SESSION_SECRET: "synthetic-session-secret-for-local-tests-only",
    TRUST_PROXY_HOPS: "1", TURNSTILE_ENABLED: "true",
    TURNSTILE_SITE_KEY: "synthetic-site", TURNSTILE_SECRET_KEY: "synthetic-secret"
});
const { default: app } = await import("../src/app.js");
const { database } = await import("../src/database/index.js");
const { env } = await import("../src/config/env.js");
assert.ok(database);
const sql = new PGlite();
let server: Server;
let origin: string;
before(async () => {
    const dir = new URL("../migrations/", import.meta.url);
    for (const file of (await readdir(dir)).filter(n => n.endsWith(".sql")).sort()) {
        await sql.exec(await readFile(new URL(file, dir), "utf8"));
    }
    database.query = sql.query.bind(sql) as typeof database.query;
    server = app.listen(0, "127.0.0.1"); await once(server, "listening");
    const address = server.address(); assert.ok(address && typeof address === "object");
    origin = `http://127.0.0.1:${address.port}`;
});
after(async () => {
    if (server) await new Promise<void>((resolve, reject) => server.close(e => e ? reject(e) : resolve()));
    await database.end(); await sql.close();
});
function request(path: string, cookie = "", form?: Record<string, string>, forwarded = "https") {
    return fetch(origin + path, {
        method: form ? "POST" : "GET", redirect: "manual",
        headers: { "X-Forwarded-Proto": forwarded, Cookie: cookie,
            ...(form ? { "Content-Type": "application/x-www-form-urlencoded" } : {}) },
        body: form ? new URLSearchParams(form) : undefined
    });
}
function cookieOf(response: Response): string {
    return (response.headers.get("set-cookie") ?? "").split(";")[0];
}
function csrf(html: string): string {
    const match = html.match(/name="_csrf"\s+value="([a-f0-9]+)"/);
    assert.ok(match); return match[1];
}
async function login() {
    const page = await request("/admin/login"); const pre = cookieOf(page);
    const token = csrf(await page.text());
    const response = await request("/admin/login", pre, { _csrf: token, username: "test-admin", password });
    assert.equal(response.status, 303); const cookie = cookieOf(response);
    assert.ok(cookie); assert.notEqual(cookie, pre);
    const dashboard = await request("/admin/contributions", cookie);
    assert.equal(dashboard.status, 200);
    return { cookie, pre, token: csrf(await dashboard.text()) };
}

test("requires HTTPS and authenticates before exposing moderation", async () => {
    assert.equal((await request("/admin/login", "", undefined, "http")).status, 400);
    const response = await request("/admin/contributions");
    assert.equal(response.status, 302); assert.equal(response.headers.get("location"), "/admin/login");
    assert.equal(response.headers.get("cache-control"), "no-store");
});

test("login CSRF, secure cookie flags, session fixation protection and logout", async () => {
    const page = await request("/admin/login");
    const set = page.headers.get("set-cookie") ?? "";
    for (const flag of ["HttpOnly", "Secure", "SameSite=Strict", "Path=/admin"]) assert.ok(set.includes(flag));
    const pre = cookieOf(page); const token = csrf(await page.text());
    assert.equal((await request("/admin/login", pre, { username: "test-admin", password })).status, 403);
    assert.equal((await request("/admin/login", pre, { _csrf: "x".repeat(64), username: "test-admin", password })).status, 403);
    const auth = await login();
    assert.equal((await request("/admin/contributions", auth.pre)).status, 302);
    assert.equal((await request("/admin/logout", auth.cookie, { _csrf: "invalid" })).status, 403);
    assert.equal((await request("/admin/logout", auth.cookie, { _csrf: auth.token })).status, 303);
    assert.equal((await request("/admin/contributions", auth.cookie)).status, 302);
    // The abandoned anonymous session is not an authenticated session.
    assert.equal((await request("/admin/contributions", pre)).status, 302);
    assert.equal(token.length, 64);
});

test("credential rotation and absolute lifetime invalidate authenticated sessions", async () => {
    const auth = await login();
    const previous = env.ADMIN_PASSWORD_HASH;
    env.ADMIN_PASSWORD_HASH = `${salt}:${"a".repeat(128)}`;
    assert.equal((await request("/admin/contributions", auth.cookie)).status, 302);
    env.ADMIN_PASSWORD_HASH = previous;
    await sql.exec(`UPDATE admin_sessions SET sess = jsonb_set(sess::jsonb, '{authenticatedAt}', '0')::json WHERE sess::jsonb->>'administrator' = 'true'`);
    assert.equal((await request("/admin/contributions", auth.cookie)).status, 302);
});

test("moderation requires authentication and CSRF, escapes text and rejects repeated review", async () => {
    const id = "12345678-1234-4234-8234-123456789abc";
    await sql.query(`INSERT INTO contributions (id,source_language,target_language,source_text,target_text,normalized_source,normalized_target,rights_confirmed,training_consent,consent_version,consent_text) VALUES ($1,'en','lez','<script>alert(1)</script>','ЧӀал','fixture','чӀал',true,true,'1.0','fixture')`, [id]);
    assert.equal((await request(`/admin/contributions/${id}/review`, "", { decision: "approved" })).status, 302);
    const auth = await login();
    const dashboard = await request("/admin/contributions", auth.cookie);
    const html = await dashboard.text(); assert.ok(html.includes("&lt;script&gt;"));
    assert.ok(!html.includes("<script>alert(1)</script>"));
    assert.equal((await request(`/admin/contributions/${id}/review`, auth.cookie, { decision: "approved" })).status, 403);
    const form = { _csrf: auth.token, decision: "approved" };
    const results = await Promise.all([request(`/admin/contributions/${id}/review`, auth.cookie, form), request(`/admin/contributions/${id}/review`, auth.cookie, form)]);
    assert.deepEqual(results.map(r => r.status).sort(), [303, 409]);
});

test("login limiter counts failed requests even with forged leftmost forwarding addresses", async () => {
    // The immediate proxy's rightmost client address remains fixed.
    for (let i = 0; i < 6; i++) {
        const response = await fetch(origin + "/admin/login", { method: "POST", redirect: "manual",
            headers: { "X-Forwarded-Proto": "https", "X-Forwarded-For": `198.51.100.${i}, 203.0.113.9`, "Content-Type": "application/x-www-form-urlencoded" }, body: "_csrf=invalid" });
        assert.equal(response.status, i < 5 ? 403 : 429);
    }
});

test("shared rate counters persist across store instances, expire and contain no raw IP", async () => {
    const { DatabaseRateLimitStore } = await import("../src/middleware/database-rate-limit.js");
    const a = new DatabaseRateLimitStore("shared-fixture");
    const b = new DatabaseRateLimitStore("shared-fixture");
    const address = "198.51.100.74";
    const hits = await Promise.all(Array.from({ length: 12 }, (_,i) => (i % 2 ? a : b).increment(address)));
    assert.equal(Math.max(...hits.map(h => h.totalHits)),12);
    const records = await sql.query<{key:string}>("SELECT key FROM request_limits WHERE key LIKE 'shared-fixture:%'");
    assert.equal(records.rows.length,1); assert.ok(!records.rows[0].key.includes(address));
    await b.decrement(address); assert.equal((await a.increment(address)).totalHits,12);
    await sql.query("UPDATE request_limits SET reset_at=NOW()-INTERVAL '1 second' WHERE key=$1", [records.rows[0].key]);
    assert.equal((await b.increment(address)).totalHits,1);
    await a.resetKey(address); assert.equal((await b.increment(address)).totalHits,1);
});
