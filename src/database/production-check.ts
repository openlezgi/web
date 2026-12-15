import type { Pool } from "pg";
import { env } from "../config/env.js";

export async function verifyProductionDatabase(database: Pick<Pool, "query">): Promise<void> {
    const url = new URL(env.DATABASE_URL!);
    if (url.searchParams.get("sslmode") !== "verify-full") {
        throw new Error("Production database requires sslmode=verify-full.");
    }
    const result = await database.query<{
        database: string; role: string; elevated: boolean; owns_tables: boolean;
        creates_schema: boolean;
    }>(`SELECT current_database() AS database, current_user AS role,
        EXISTS (SELECT 1 FROM pg_roles r WHERE pg_has_role(current_user,r.oid,'MEMBER')
            AND (r.rolsuper OR r.rolcreaterole OR r.rolcreatedb OR r.rolbypassrls OR r.rolname='neon_superuser')) AS elevated,
        EXISTS (SELECT 1 FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace
            WHERE n.nspname='public' AND c.relname IN
                ('contributions','admin_sessions','request_limits','deployment_environment')
            AND pg_has_role(current_user,c.relowner,'MEMBER')) AS owns_tables,
        has_schema_privilege(current_user,'public','CREATE') AS creates_schema`);
    const identity = result.rows[0];
    if (!identity || identity.database !== env.PRODUCTION_DATABASE_NAME ||
        identity.role !== env.PRODUCTION_DATABASE_ROLE || identity.elevated ||
        identity.owns_tables || identity.creates_schema) {
        throw new Error("Production database identity or role isolation check failed.");
    }
    const marker = await database.query<{ name: string }>("SELECT name FROM deployment_environment WHERE singleton=TRUE");
    if (marker.rows[0]?.name !== env.DEPLOYMENT_ENVIRONMENT) {
        throw new Error("Production database environment marker is missing.");
    }
    // Check migration availability and grants without reading contribution text.
    await database.query("SELECT is_test,turnstile_token_hash FROM contributions LIMIT 0");
    await database.query("SELECT sid FROM admin_sessions LIMIT 0");
    await database.query("SELECT key FROM request_limits LIMIT 0");
}
