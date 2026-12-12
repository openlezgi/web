import "dotenv/config";
import { z } from "zod";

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
    ]).default("development")
});

export const env = schema.parse(process.env);
