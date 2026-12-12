import app from "./app.js";
import { env } from "./config/env.js";
import {
    initializeDictionary
} from "./services/dictionary.service.js";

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

function shutdown() {
    console.log("\nShutting down OpenLezgi...");

    server.close(() => {
        process.exit(0);
    });
}

process.on("SIGINT", shutdown);
process.on("SIGTERM", shutdown);
