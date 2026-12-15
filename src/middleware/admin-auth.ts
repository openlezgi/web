
import session from "express-session";
import connectPgSimple from "connect-pg-simple";

import {
    createHash,
    randomBytes,
    scrypt,
    timingSafeEqual
} from "node:crypto";

import { promisify } from "node:util";

import type {
    Request,
    Response,
    NextFunction
} from "express";

import { env } from "../config/env.js";
import { getDatabase } from "../database/index.js";

const scryptAsync = promisify(scrypt);
export const ADMIN_SESSION_LIFETIME = 8 * 60 * 60 * 1000;

// Bind authenticated sessions to the configured credentials without storing them.
export function credentialVersion(): string {
    return createHash("sha256")
        .update(JSON.stringify([env.ADMIN_USERNAME, env.ADMIN_PASSWORD_HASH]))
        .digest("hex");
}

export function hasValidAdminSession(req: Request): boolean {
    const issued = req.session.authenticatedAt;
    return req.session.administrator === true &&
        typeof issued === "number" && Number.isFinite(issued) &&
        issued <= Date.now() && Date.now() - issued < ADMIN_SESSION_LIFETIME &&
        req.session.credentialVersion === credentialVersion();
}

declare module "express-session" {

    interface SessionData {
        administrator?: boolean;
        authenticatedAt?: number;
        credentialVersion?: string;
        csrfToken?: string;
    }
}


export function createAdminSessionMiddleware() {

    const PgSession = connectPgSimple(session);

    return session({

        name: "openlezgi.admin",

        secret: env.SESSION_SECRET!,

        store: new PgSession({
            pool: getDatabase(),
            tableName: "admin_sessions",
            createTableIfMissing: false,
            errorLog: () => console.error("Administrator session storage failed.")
        }),

        resave: false,
        saveUninitialized: false,

        cookie: {
            httpOnly: true,
            secure: env.NODE_ENV === "production",
            sameSite: "strict",
            maxAge: ADMIN_SESSION_LIFETIME,
            path: "/admin"
        }
    });
}


export async function verifyCredentials(
    username: string,
    password: string
): Promise<boolean> {

    const stored = env.ADMIN_PASSWORD_HASH;

    if (!stored || password.length > 256) {
        return false;
    }

    const [salt, expectedHash] = stored.split(":");

    const actual = await scryptAsync(
        password,
        salt,
        64
    ) as Buffer;

    const expected = Buffer.from(
        expectedHash,
        "hex"
    );

    const valid =
        actual.length === expected.length &&
        timingSafeEqual(actual, expected);

    return valid && username === env.ADMIN_USERNAME;
}


export function requireAdmin(
    req: Request,
    res: Response,
    next: NextFunction
) {

    if (!hasValidAdminSession(req)) {
        res.redirect("/admin/login");
        return;
    }

    next();
}


export function getCsrfToken(
    req: Request
): string {

    if (!req.session.csrfToken) {

        req.session.csrfToken =
            randomBytes(32).toString("hex");
    }

    return req.session.csrfToken;
}


export function verifyCsrf(
    req: Request,
    res: Response,
    next: NextFunction
) {

    const expected = req.session.csrfToken;
    const received = req.body?._csrf;

    if (
        !expected ||
        typeof received !== "string" ||
        received.length !== expected.length
    ) {
        res.status(403).send("Invalid CSRF token.");
        return;
    }

    const a = Buffer.from(expected);
    const b = Buffer.from(received);

    if (
        a.length !== b.length ||
        !timingSafeEqual(a, b)
    ) {
        res.status(403).send("Invalid CSRF token.");
        return;
    }

    next();
}

