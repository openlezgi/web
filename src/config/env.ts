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
    ]).default("development"),

    DICTIONARY_DATA_PATH: z.string()
        .default("../OpenLezgi/normalized/lexical/dataset.json"),

    DICTIONARY_ENABLED: z.enum(["true", "false"])
        .default("false")
        .transform(value => value === "true"),
});

export const env = schema.parse(process.env);
