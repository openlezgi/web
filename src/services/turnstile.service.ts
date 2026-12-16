
import { env } from "../config/env.js";
import { z } from "zod";
import {
    TURNSTILE_ACTION,
    TURNSTILE_ORIGIN
} from "../config/contributions.js";

const responseSchema = z.object({

    success: z.boolean(),

    hostname: z.string().optional(),

    action: z.string().optional(),

    "error-codes": z.array(z.string())
        .optional()
});

export type TurnstileResult =
    | "valid"
    | "invalid"
    | "unavailable";


export async function verifyTurnstile(
    token?: string
): Promise<TurnstileResult> {

    if (!env.TURNSTILE_ENABLED) {

        return env.NODE_ENV === "production"
            ? "invalid"
            : "valid";
    }

    if (
        !token ||
        token.length > 2048 ||
        !env.TURNSTILE_SECRET_KEY
    ) {
        return "invalid";
    }

    try {

        const response = await fetch(
            `${TURNSTILE_ORIGIN}/turnstile/v0/siteverify`,
            {
                method: "POST",
                redirect: "error",

                headers: {
                    "Content-Type": "application/json"
                },

                body: JSON.stringify({
                    secret: env.TURNSTILE_SECRET_KEY,
                    response: token
                }),

                signal: AbortSignal.timeout(5000)
            }
        );

        if (!response.ok) {
            return "unavailable";
        }

        const parsed = responseSchema.safeParse(
            await response.json()
        );

        if (!parsed.success) {
            return "unavailable";
        }

        const result = parsed.data;

        if (!result.success) {
            const codes = result["error-codes"];

            return codes?.some(code =>
                code === "internal-error" ||
                code === "missing-input-secret" ||
                code === "invalid-input-secret"
            ) ? "unavailable" : "invalid";
        }

        if (env.NODE_ENV === "production") {

            // Both exact first-party names are valid during the canonical-domain
            // migration. Staging continues to require its configured hostname.
            const allowedHostnames = env.DEPLOYMENT_ENVIRONMENT === "production"
                ? ["openlezgi.org", "www.openlezgi.org"]
                : [env.TURNSTILE_EXPECTED_HOSTNAME];
            if (!result.hostname || !allowedHostnames.includes(result.hostname)) {
                return "invalid";
            }

            if (result.action !== TURNSTILE_ACTION) {
                return "invalid";
            }
        }

        return "valid";

    } catch {

        return "unavailable";
    }
}

