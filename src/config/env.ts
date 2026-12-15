import "dotenv/config";
import { z } from "zod";
import { parseTrustedProxyCidrs } from "./proxy.js";
import { isTurnstileTestKey } from "./contributions.js";

const schema = z.object({
    PORT: z.coerce.number()
        .int()
        .min(1)
        .max(65535)
        .default(3000),

    HOST: z.string()
        .default("127.0.0.1"),

    NODE_ENV: z.enum([
        "development",
        "production",
        "test"
    ]).default("development"),

    DICTIONARY_DATA_PATH: z.string().trim().min(1).optional(),

    DICTIONARY_ENABLED: z.enum(["true", "false"])
        .default("true")
        .transform(value => value === "true"),

    DATABASE_URL: z.string().optional(),
    PRODUCTION_DATABASE_NAME: z.string().trim().min(1).optional(),
    PRODUCTION_DATABASE_ROLE: z.string().trim().min(1).optional(),
    RATE_LIMIT_SECRET: z.string().min(32).optional(),

    CONTRIBUTIONS_ENABLED: z.enum(["true", "false"])
        .default("false")
        .transform(value => value === "true"),

    ADMIN_ENABLED: z.enum(["true", "false"])
    .default("false")
    .transform(value => value === "true"),

    ADMIN_USERNAME: z.string()
        .default("admin"),

    ADMIN_PASSWORD_HASH: z.string()
        .regex(/^[a-f0-9]{32}:[a-f0-9]{128}$/)
        .optional(),

    SESSION_SECRET: z.string()
        .min(32)
        .optional(),

    TRUST_PROXY_CIDRS: z.string().trim().min(1).transform(parseTrustedProxyCidrs).optional(),

    TRUST_PROXY_HOPS: z.coerce.number()
        .int()
        .min(0)
        .max(10)
        .default(0),

    TURNSTILE_ENABLED: z.enum(["true", "false"])
        .default("false")
        .transform(value => value === "true"),

    TURNSTILE_SITE_KEY: z.string()
        .trim()
        .min(1)
        .optional(),

    TURNSTILE_SECRET_KEY: z.string()
        .trim()
        .min(1)
        .optional(),
});

export const env = schema.parse(process.env);

if (
    env.ADMIN_ENABLED &&
    (
        !env.DATABASE_URL ||
        !env.CONTRIBUTIONS_ENABLED ||
        !env.ADMIN_PASSWORD_HASH ||
        !env.SESSION_SECRET
    )
) {
    throw new Error(
        "Administrator configuration is incomplete."
    );
}

if (
    env.TURNSTILE_ENABLED &&
    (
        !env.TURNSTILE_SITE_KEY ||
        !env.TURNSTILE_SECRET_KEY
    )
) {
    throw new Error(
        "Turnstile configuration is incomplete."
    );
}

if (env.NODE_ENV === "production" && env.TURNSTILE_ENABLED) {

    if (
        isTurnstileTestKey(env.TURNSTILE_SITE_KEY) ||
        isTurnstileTestKey(env.TURNSTILE_SECRET_KEY)
    ) {
        throw new Error(
            "Turnstile test keys are forbidden in production."
        );
    }
}

if (env.NODE_ENV === "production" && env.CONTRIBUTIONS_ENABLED) {
    if (!env.TURNSTILE_ENABLED) {
        throw new Error(
            "Production contributions require Turnstile."
        );
    }

    if (!env.DATABASE_URL) {
        throw new Error(
            "Production contributions require a database."
        );
    }

    if (!env.PRODUCTION_DATABASE_NAME || !env.PRODUCTION_DATABASE_ROLE || !env.RATE_LIMIT_SECRET) {
        throw new Error("Production database identity and rate-limit secret are required.");
    }

    if (env.TRUST_PROXY_HOPS === 0 && !env.TRUST_PROXY_CIDRS) {
        throw new Error(
            "Production proxy configuration is required."
        );
    }
}
