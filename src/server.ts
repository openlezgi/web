import app from "./app.js";
import { env } from "./config/env.js";
import {
    initializeDictionary
} from "./services/dictionary.service.js";
import { verifyProductionDatabase } from "./database/production-check.js";
import { getDatabase } from "./database/index.js";
import { closeDatabase } from "./database/index.js";

if (env.NODE_ENV === "production" && env.CONTRIBUTIONS_ENABLED) {
    try {
        await verifyProductionDatabase(getDatabase());
    } catch {
        console.error("Production contribution database checks failed. Server startup refused.");
        await closeDatabase();
        process.exit(1);
    }
}
initializeDictionary();

const server = app.listen(
    env.PORT,
    env.HOST,
    () => {
        console.log(
            `OpenLezgi v${app.locals.version}`
        );

        console.log(
            `Server: http://${env.HOST}:${env.PORT}`
        );

        console.log(
            `Environment: ${env.NODE_ENV}`
        );
    }
);

let shuttingDown = false;

function shutdown() {
    if (shuttingDown) return;
    shuttingDown = true;

    console.log("\nShutting down OpenLezgi...");

    server.close(async () => {
        try {
            await closeDatabase();

            console.log("Database connections closed.");

            process.exit(0);
        } catch {
            process.exit(1);
        }
    });
}

process.on("SIGINT", shutdown);
process.on("SIGTERM", shutdown);
