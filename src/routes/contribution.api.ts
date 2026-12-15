
import { createHash } from "node:crypto";
import { Router, json } from "express";
import { z } from "zod";
import { rateLimit } from "express-rate-limit";

import { sharedRateLimitStore } from "../middleware/database-rate-limit.js";

import { env } from "../config/env.js";
import { database } from "../database/index.js";

import {
    createContribution,
    getContributionStats,
    DuplicateContributionError,
    InvalidContributionError,
    UsedTurnstileTokenError
} from "../services/contribution.service.js";

import {
    CONTRIBUTION_LICENSE,
    CONSENT_VERSION,
    RIGHTS_TEXT,
    CONSENT_TEXT,
    isTurnstileTestKey
} from "../config/contributions.js";

import {
    verifyTurnstile
} from "../services/turnstile.service.js";


const router = Router();


const languages = z.enum([
    "lez",
    "ru",
    "az",
    "en"
]);


const sentence = z.string()
    .trim()
    .min(1)
    .max(1000)
    .refine(
        text => /\p{L}/u.test(text),
        "Text must contain letters."
    );


const contributionSchema = z.object({

    sourceLanguage: languages,
    targetLanguage: languages,

    sourceText: sentence,
    targetText: sentence,

    dialect: z.string()
        .trim()
        .max(64)
        .optional(),

    rightsConfirmed: z.literal(true),
    trainingConsent: z.literal(true),

    consentVersion: z.literal(CONSENT_VERSION),

    turnstileToken: z.string()
        .min(1)
        .max(2048)
        .optional(),

}).strict().superRefine((data, ctx) => {

    if (data.sourceLanguage === data.targetLanguage) {
        ctx.addIssue({
            code: "custom",
            path: ["targetLanguage"],
            message: "Languages must differ."
        });
    }

    if (
        data.sourceLanguage !== "lez" &&
        data.targetLanguage !== "lez"
    ) {
        ctx.addIssue({
            code: "custom",
            path: ["targetLanguage"],
            message: "One language must be Lezgian."
        });
    }

    if (
        data.sourceText.normalize("NFC").toLowerCase() ===
        data.targetText.normalize("NFC").toLowerCase()
    ) {
        ctx.addIssue({
            code: "custom",
            path: ["targetText"],
            message: "The submitted texts are identical."
        });
    }
});


const submissionLimiter = rateLimit({

    store: sharedRateLimitStore("contribution-submit"),
    windowMs: 60 * 60 * 1000,

    limit: 30,

    standardHeaders: "draft-7",
    legacyHeaders: false,

    message: {
        error: {
            code: "RATE_LIMIT",
            message: "Too many submissions. Try again later."
        }
    }
});


router.use((req, res, next) => {

    if (!env.CONTRIBUTIONS_ENABLED || !database) {
        res.status(503).json({
            error: {
                code: "CONTRIBUTIONS_DISABLED",
                message: "Contributions are currently unavailable."
            }
        });

        return;
    }

    next();
});


router.get("/", (req, res) => {

    res.json({
        name: "OpenLezgi Contributions",
        license: CONTRIBUTION_LICENSE,
        consentVersion: CONSENT_VERSION,
        rightsText: RIGHTS_TEXT,
        consentText: CONSENT_TEXT,

        languages: ["lez", "ru", "az", "en"],

        maxTextLength: 1000,
        turnstileRequired: env.TURNSTILE_ENABLED
    });
});


const statsLimiter = rateLimit({
    store: sharedRateLimitStore("contribution-stats"),
    windowMs: 60_000, limit: 60, standardHeaders: "draft-7", legacyHeaders: false
});
let statsCache: { expires: number; data: unknown } | undefined;
router.get("/stats", statsLimiter, async (req, res) => {

    try {
        if (!statsCache || statsCache.expires < Date.now()) {
            statsCache = { expires: Date.now() + 15_000, data: await getContributionStats() };
        }
        res.json({ data: statsCache.data });

    } catch {
        res.status(503).json({
            error: {
                code: "DATABASE_UNAVAILABLE"
            }
        });
    }
});


router.post(
    "/",
    submissionLimiter,
    json({ limit: "16kb" }),

    async (req, res) => {

        if (!req.is("application/json")) {
            res.status(415).json({
                error: {
                    code: "UNSUPPORTED_MEDIA_TYPE"
                }
            });

            return;
        }

        const parsed =
            contributionSchema.safeParse(req.body);

        if (!parsed.success) {

            res.status(400).json({
                error: {
                    code: "INVALID_CONTRIBUTION",
                    details: parsed.error.issues
                }
            });

            return;
        }

        const { turnstileToken, ...input } = parsed.data;
        const verification = await verifyTurnstile(turnstileToken);

        if (verification === "invalid") {
            res.status(400).json({
                error: {
                    code: "TURNSTILE_INVALID",
                    message: "Complete a new security check and try again."
                }
            });
            return;
        }

        if (verification === "unavailable") {
            res.status(503).json({
                error: {
                    code: "TURNSTILE_UNAVAILABLE",
                    message: "Security verification is temporarily unavailable. Try again shortly."
                }
            });
            return;
        }

        // The dummy widget reuses a fixed token across otherwise valid submissions.
        const tokenHash = env.TURNSTILE_ENABLED && turnstileToken &&
            !isTurnstileTestKey(env.TURNSTILE_SECRET_KEY)
            ? createHash("sha256").update(turnstileToken).digest()
            : null;

        try {

            const contribution =
                await createContribution(input, tokenHash);

            res.status(201).json({
                data: contribution,
                message: "Thank you for your contribution!"
            });

        } catch (error) {

            if (error instanceof InvalidContributionError) {
                res.status(400).json({ error: { code: "INVALID_CONTRIBUTION", message: error.message } });
                return;
            }

            if (error instanceof UsedTurnstileTokenError) {
                res.status(409).json({
                    error: {
                        code: "TURNSTILE_ALREADY_USED",
                        message: error.message
                    }
                });
                return;
            }

            if (error instanceof DuplicateContributionError) {

                res.status(409).json({
                    error: {
                        code: "DUPLICATE_CONTRIBUTION",
                        message: error.message
                    }
                });

                return;
            }

            console.error(
                "Contribution insertion failed"
            );

            res.status(500).json({
                error: {
                    code: "SUBMISSION_FAILED",
                    message: "Unable to save contribution."
                }
            });
        }
    }
);


export default router;

