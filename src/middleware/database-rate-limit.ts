import { createHmac, randomBytes } from "node:crypto";
import type { Options, Store } from "express-rate-limit";
import { env } from "../config/env.js";
import { getDatabase } from "../database/index.js";

// Never persist raw client IPs. Production requires a dedicated shared secret.
const secret = env.RATE_LIMIT_SECRET ?? randomBytes(32).toString("hex");
export class DatabaseRateLimitStore implements Store {
    windowMs = 60_000;
    localKeys = false;
    private lastCleanup = 0;
    constructor(private readonly namespace: string) {}
    init(options: Options) { this.windowMs = options.windowMs; }
    private key(value: string) {
        return `${this.namespace}:${createHmac("sha256", secret).update(value).digest("hex")}`;
    }
    async increment(key: string) {
        const database = getDatabase();
        // Bounded cleanup also runs after restarts and on active replicas.
        if (Date.now() - this.lastCleanup > 300_000) {
            this.lastCleanup = Date.now();
            await database.query(`DELETE FROM request_limits WHERE key IN
                (SELECT key FROM request_limits WHERE reset_at < NOW() ORDER BY reset_at LIMIT 1000)`);
        }
        const result = await database.query<{ hits: number; reset_at: Date }>(`
            INSERT INTO request_limits (key,hits,reset_at)
            VALUES ($1,1,NOW() + $2 * INTERVAL '1 millisecond')
            ON CONFLICT (key) DO UPDATE SET
                hits = CASE WHEN request_limits.reset_at <= NOW() THEN 1 ELSE request_limits.hits + 1 END,
                reset_at = CASE WHEN request_limits.reset_at <= NOW() THEN EXCLUDED.reset_at ELSE request_limits.reset_at END
            RETURNING hits,reset_at`, [this.key(key), this.windowMs]);
        return { totalHits: result.rows[0].hits, resetTime: new Date(result.rows[0].reset_at) };
    }
    async decrement(key: string) {
        await getDatabase().query("UPDATE request_limits SET hits = GREATEST(0,hits-1) WHERE key=$1", [this.key(key)]);
    }
    async resetKey(key: string) {
        await getDatabase().query("DELETE FROM request_limits WHERE key=$1", [this.key(key)]);
    }
}
export function sharedRateLimitStore(namespace: string): Store | undefined {
    return env.NODE_ENV === "production" ? new DatabaseRateLimitStore(namespace) : undefined;
}
