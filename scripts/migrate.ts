import "dotenv/config";
import pg from "pg";
import { readdir, readFile } from "node:fs/promises";
import { createHash } from "node:crypto";

if (!process.env.MIGRATION_DATABASE_URL) throw new Error("MIGRATION_DATABASE_URL is required; runtime credentials are not used.");
const client = new pg.Client({ connectionString: process.env.MIGRATION_DATABASE_URL });
try {
    await client.connect();
    await client.query("SELECT pg_advisory_lock(73924601)");
    await client.query("CREATE TABLE IF NOT EXISTS schema_migrations (name TEXT PRIMARY KEY, sha256 TEXT NOT NULL, applied_at TIMESTAMPTZ NOT NULL DEFAULT NOW())");
    const dir = new URL("../migrations/", import.meta.url);
    for (const name of (await readdir(dir)).filter(n => /^\d+.*\.sql$/.test(n)).sort()) {
        const sql = await readFile(new URL(name, dir), "utf8");
        const checksum = createHash("sha256").update(sql).digest("hex");
        const existing = await client.query("SELECT sha256 FROM schema_migrations WHERE name=$1", [name]);
        if (existing.rows.length) {
            if (existing.rows[0].sha256 !== checksum) throw new Error("Applied migration checksum changed.");
            continue;
        }
        await client.query("BEGIN");
        try {
            await client.query(sql);
            await client.query("INSERT INTO schema_migrations(name,sha256) VALUES($1,$2)", [name, checksum]);
            await client.query("COMMIT");
            console.log(`Applied ${name}`);
        } catch { await client.query("ROLLBACK"); throw new Error(`Migration failed: ${name}`); }
    }
} catch { console.error("Database migration failed; inspect configuration and schema privately."); process.exitCode = 1; }
finally { await client.end(); }
