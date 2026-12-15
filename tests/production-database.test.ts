import assert from "node:assert/strict";
import { test } from "node:test";
import type { Pool } from "pg";
Object.assign(process.env, { DOTENV_CONFIG_PATH: "/dev/null", NODE_ENV: "test", ADMIN_ENABLED: "false", CONTRIBUTIONS_ENABLED: "false", TURNSTILE_ENABLED: "false" });
const { env } = await import("../src/config/env.js");
const { verifyProductionDatabase } = await import("../src/database/production-check.js");
env.DATABASE_URL = "postgresql://synthetic:synthetic@localhost/production?sslmode=verify-full";
env.PRODUCTION_DATABASE_NAME = "production"; env.PRODUCTION_DATABASE_ROLE = "runtime";
const valid = { database: "production", role: "runtime", elevated: false, owns_tables: false, creates_schema: false };
function connection(identity = valid, marker = "production") {
    return { query: async (sql: string) => ({ rows: sql.includes("current_database()") ? [identity] : sql.includes("WHERE singleton") ? [{ name: marker }] : [] }) } as unknown as Pick<Pool,"query">;
}
test("production accepts only the declared isolated identity and environment", async () => {
    await verifyProductionDatabase(connection());
    env.DEPLOYMENT_ENVIRONMENT = "staging";
    await verifyProductionDatabase(connection(valid,"staging"));
    await assert.rejects(verifyProductionDatabase(connection()),/marker/);
    env.DEPLOYMENT_ENVIRONMENT = "production";
    for (const overrides of [{database:"development"},{role:"owner"},{elevated:true},{owns_tables:true},{creates_schema:true}]) {
        await assert.rejects(verifyProductionDatabase(connection({...valid,...overrides})),/isolation/);
    }
    await assert.rejects(verifyProductionDatabase(connection(valid,"development")),/marker/);
});
test("production refuses weaker TLS and unavailable migration tables", async () => {
    const previous = env.DATABASE_URL; env.DATABASE_URL = "postgresql://synthetic@localhost/production?sslmode=require";
    await assert.rejects(verifyProductionDatabase(connection()),/verify-full/); env.DATABASE_URL = previous;
    const failing = { query: async () => { throw new Error("unavailable"); } } as unknown as Pick<Pool,"query">;
    await assert.rejects(verifyProductionDatabase(failing),/unavailable/);
});
