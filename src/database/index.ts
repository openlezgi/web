
import pg from "pg";
import { env } from "../config/env.js";

const { Pool } = pg;

export const database =
    env.CONTRIBUTIONS_ENABLED && env.DATABASE_URL
        ? new Pool({
            connectionString: env.DATABASE_URL,

            max: 5,
            min: 0,

            idleTimeoutMillis: 10000,
            connectionTimeoutMillis: 10000,

            keepAlive: true,
            keepAliveInitialDelayMillis: 10000
        })
        : null;

// Handle unexpected idle connection failures.
database?.on("error", () => {
    console.warn("[Database] Idle connection failed.");
});

export function getDatabase() {
    if (!database) {
        throw new Error("Database unavailable");
    }

    return database;
}

export async function checkDatabase(): Promise<boolean> {
    if (!database) return false;

    await database.query("SELECT 1");

    return true;
}

export async function closeDatabase(): Promise<void> {
    await database?.end();
}

