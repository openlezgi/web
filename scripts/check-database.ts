import {
    database,
    checkDatabase
} from "../src/database/index.js";

try {
    const connected = await checkDatabase();

    console.log(
        connected
            ? "Database connected successfully."
            : "Database disabled."
    );

    if (database) {
        const result = await database.query(`
            SELECT COUNT(*)::int AS total
            FROM contributions
        `);

        console.log(
            "Total contributions:",
            result.rows[0].total
        );
    }

} catch {
    console.error("Database connectivity check failed.");
    process.exitCode = 1;

} finally {
    await database?.end();
}
