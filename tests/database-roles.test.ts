import assert from "node:assert/strict";
import { readdir,readFile } from "node:fs/promises";
import { test } from "node:test";
import type { Pool } from "pg";
import { PGlite } from "@electric-sql/pglite";
Object.assign(process.env,{DOTENV_CONFIG_PATH:"/dev/null",NODE_ENV:"test",ADMIN_ENABLED:"false",CONTRIBUTIONS_ENABLED:"false",TURNSTILE_ENABLED:"false"});
const { env } = await import("../src/config/env.js");
const { verifyProductionDatabase } = await import("../src/database/production-check.js");
test("provisioned runtime/export roles enforce privileges in PostgreSQL", async () => {
    const sql = new PGlite();
    try {
        const dir = new URL("../migrations/",import.meta.url);
        for (const file of (await readdir(dir)).filter(n=>n.endsWith(".sql")).sort()) await sql.exec(await readFile(new URL(file,dir),"utf8"));
        await sql.exec(await readFile(new URL("../operations/production-roles.sql",import.meta.url),"utf8"));
        const identity = await sql.query<{name:string}>("SELECT current_database() AS name");
        env.DATABASE_URL="postgresql://synthetic@localhost/unused?sslmode=verify-full";
        env.PRODUCTION_DATABASE_NAME=identity.rows[0].name;env.PRODUCTION_DATABASE_ROLE="openlezgi_runtime";
        await sql.exec("SET ROLE openlezgi_runtime");
        await verifyProductionDatabase({query:sql.query.bind(sql)} as unknown as Pick<Pool,"query">);
        const result = await sql.query<{id:string}>(`INSERT INTO contributions (source_language,target_language,source_text,target_text,normalized_source,normalized_target,rights_confirmed,training_consent,consent_version,consent_text) VALUES ('en','lez','test','чӀал','test','чӀал',TRUE,TRUE,'1.0','fixture') RETURNING id`);
        await sql.query("UPDATE contributions SET status='approved',reviewed_at=NOW(),review_notes='fixture' WHERE id=$1",[result.rows[0].id]);
        await assert.rejects(sql.exec("DELETE FROM contributions"),/permission denied/);
        await assert.rejects(sql.exec("UPDATE contributions SET is_test=TRUE"),/permission denied/);
        await assert.rejects(sql.exec("UPDATE deployment_environment SET name='development'"),/permission denied/);
        await assert.rejects(sql.exec("CREATE TABLE unauthorized (id integer)"),/permission denied/);
        await sql.exec("RESET ROLE; SET ROLE openlezgi_export");
        const exported = await sql.query("SELECT * FROM community_export_records");assert.equal(exported.rows.length,1);
        await assert.rejects(sql.exec("SELECT * FROM contributions"),/permission denied/);
        await assert.rejects(sql.exec("SELECT * FROM admin_sessions"),/permission denied/);
        await assert.rejects(sql.exec("UPDATE contributions SET status='rejected'"),/permission denied/);
    } finally { await sql.close(); }
});
