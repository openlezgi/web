import express from "express";
import helmet from "helmet";
import path from "node:path";
import { fileURLToPath } from "node:url";

import { env } from "./config/env.js";
import webRouter from "./routes/web.js";
import apiRouter from "./routes/api.js";

import {
    notFound,
    errorHandler
} from "./middleware/errors.js";

const __dirname = path.dirname(
    fileURLToPath(import.meta.url)
);

const root = path.resolve(__dirname, "..");

const app = express();

// Security

app.disable("x-powered-by");

app.use(helmet({
    contentSecurityPolicy: {
        directives: {
            upgradeInsecureRequests:
                env.NODE_ENV === "production"
                    ? []
                    : null
        }
    }
}));

// Request body parsing

app.use(express.json({
    limit: "100kb"
}));

app.use(express.urlencoded({
    extended: false,
    limit: "100kb"
}));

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
app.use("/", webRouter);

// Error handling

app.use(notFound);
app.use(errorHandler);

export default app;
