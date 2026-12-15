
import {
    randomBytes,
    scryptSync
} from "node:crypto";

const password = randomBytes(24)
    .toString("base64url");

const salt = randomBytes(16)
    .toString("hex");

const hash = scryptSync(
    password,
    salt,
    64
).toString("hex");

const secret = randomBytes(48)
    .toString("hex");

console.log("\nSave this password securely:\n");
console.log(password);

console.log("\nAdd these variables to .env:\n");

console.log(`ADMIN_ENABLED=true`);
console.log(`ADMIN_USERNAME=admin`);
console.log(`ADMIN_PASSWORD_HASH=${salt}:${hash}`);
console.log(`SESSION_SECRET=${secret}`);

