import express from "express";
import helmet from "helmet";
import path from "node:path";
import { fileURLToPath } from "node:url";

import { env } from "./config/env.js";
import { TURNSTILE_ORIGIN } from "./config/contributions.js";
import webRouter from "./routes/web.js";
import apiRouter from "./routes/api.js";

import {
    notFound,
    errorHandler
} from "./middleware/errors.js";

const __dirname = path.dirname(
    fileURLToPath(import.meta.url)
);

import adminRouter from "./routes/admin.js";

const root = path.resolve(__dirname, "..");

const app = express();

app.set(
    "trust proxy",
    env.TRUST_PROXY_CIDRS ?? (env.TRUST_PROXY_HOPS === 0 ? false : env.TRUST_PROXY_HOPS)
);

// Security

app.disable("x-powered-by");

const cspDirectives = {
    upgradeInsecureRequests: env.NODE_ENV === "production" ? [] : null
};

app.use(helmet({ contentSecurityPolicy: { directives: cspDirectives } }));

if (env.CONTRIBUTIONS_ENABLED && env.TURNSTILE_ENABLED && env.DATABASE_URL) {
    app.get("/contribute", helmet.contentSecurityPolicy({
        directives: {
            ...cspDirectives,
            scriptSrc: ["'self'", TURNSTILE_ORIGIN],
            frameSrc: [TURNSTILE_ORIGIN]
        }
    }));
}

// EJS configuration

app.set("view engine", "ejs");
app.set("views", path.join(root, "views"));

// Static files

app.use(express.static(
    path.join(root, "public")
));

// Global template variables

app.locals.siteName = "OpenLezgi";
app.locals.version = "0.1.0";

// Routes
app.use("/api/v1", apiRouter);
app.use(
    "/admin",
    adminRouter
);
app.use("/", webRouter);

// Error handling

app.use(notFound);
app.use(errorHandler);

export default app;
