
import { Router, urlencoded } from "express";
import { z } from "zod";
import { rateLimit } from "express-rate-limit";

import { sharedRateLimitStore } from "../middleware/database-rate-limit.js";

import { env } from "../config/env.js";

import {
    createAdminSessionMiddleware,
    verifyCredentials,
    credentialVersion,
    hasValidAdminSession,
    requireAdmin,
    getCsrfToken,
    verifyCsrf
} from "../middleware/admin-auth.js";

import {
    listContributions,
    getModerationStats,
    reviewContribution
} from "../services/moderation.service.js";


const router = Router();


// Secure cookies and protocol checks depend on the verified proxy boundary.
router.use((req, res, next) => {
    res.setHeader("Cache-Control", "no-store");
    if (!env.ADMIN_ENABLED) { res.sendStatus(404); return; }
    if (env.NODE_ENV === "production" && !req.secure) {
        res.status(400).send("HTTPS is required for administration.");
        return;
    }
    next();
});
if (env.ADMIN_ENABLED) router.use(createAdminSessionMiddleware());
const parseForm = urlencoded({ extended: false, limit: "16kb" });


const loginLimiter = rateLimit({

    store: sharedRateLimitStore("admin-login"),
    windowMs: 15 * 60 * 1000,
    limit: 5,

    standardHeaders: "draft-7",
    legacyHeaders: false,

    skipSuccessfulRequests: true,

    message: "Too many login attempts."
});


const loginSchema = z.object({

    username: z.string().min(1).max(128),

    password: z.string().min(1).max(256)
});


router.get("/", (req, res) => {
    res.redirect("/admin/contributions");
});


router.get("/login", (req, res) => {

    if (hasValidAdminSession(req)) {
        res.redirect("/admin/contributions");
        return;
    }

    res.render("pages/admin/login", {

        title: "Administrator Login",
        page: "admin",

        csrfToken: getCsrfToken(req),
        error: null
    });
});


router.post(
    "/login",

    loginLimiter,
    parseForm,
    verifyCsrf,

    async (req, res, next) => {

        const parsed = loginSchema.safeParse(req.body);

        const valid =
            parsed.success &&
            await verifyCredentials(
                parsed.data.username,
                parsed.data.password
            );

        if (!valid) {

            res.status(401).render(
                "pages/admin/login",
                {
                    title: "Administrator Login",
                    page: "admin",

                    csrfToken: getCsrfToken(req),
                    error: "Invalid username or password."
                }
            );

            return;
        }

        req.session.regenerate(error => {

            if (error) {
                next(error);
                return;
            }

            req.session.administrator = true;
            req.session.authenticatedAt = Date.now();
            req.session.credentialVersion = credentialVersion();

            getCsrfToken(req);

            req.session.save(error => {

                if (error) {
                    next(error);
                    return;
                }

                res.redirect(
                    303,
                    "/admin/contributions"
                );
            });
        });
    }
);


router.post(
    "/logout",

    requireAdmin,
    parseForm,
    verifyCsrf,

    (req, res, next) => {

        req.session.destroy(error => {

            if (error) {
                next(error);
                return;
            }

            res.clearCookie(
                "openlezgi.admin",
                { path: "/admin" }
            );

            res.redirect(303, "/admin/login");
        });
    }
);


const dashboardSchema = z.object({

    status: z.enum([
        "pending",
        "approved",
        "rejected"
    ]).default("pending"),

    offset: z.coerce.number()
        .int()
        .min(0)
        .max(1000000)
        .default(0)
});


router.get(
    "/contributions",

    requireAdmin,

    async (req, res) => {

        const parsed =
            dashboardSchema.safeParse(req.query);

        if (!parsed.success) {
            res.status(400).send("Invalid filters.");
            return;
        }

        const { status, offset } = parsed.data;

        const limit = 25;

        const [contributions, stats] =
            await Promise.all([

                listContributions(
                    status,
                    limit,
                    offset
                ),

                getModerationStats()
            ]);

        res.render("pages/admin/contributions", {

            title: "Contribution Moderation",
            page: "admin",

            contributions,
            stats,
            status,

            offset,
            limit,

            csrfToken: getCsrfToken(req)
        });
    }
);


const reviewSchema = z.object({

    decision: z.enum([
        "approved",
        "rejected"
    ]),

    notes: z.string()
        .trim()
        .max(1000)
        .optional()
});


router.post(
    "/contributions/:id/review",

    requireAdmin,
    parseForm,
    verifyCsrf,

    async (req, res) => {

        const id = z.uuid().safeParse(req.params.id);

        const review =
            reviewSchema.safeParse(req.body);

        if (!id.success || !review.success) {
            res.status(400).send("Invalid review.");
            return;
        }

        const updated = await reviewContribution(
            id.data,
            review.data.decision,
            review.data.notes
        );

        if (!updated) {
            res.status(409).send(
                "Contribution unavailable or already reviewed."
            );
            return;
        }

        res.redirect(
            303,
            "/admin/contributions"
        );
    }
);


export default router;

