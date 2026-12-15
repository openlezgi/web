
import { Router } from "express";
import { rateLimit } from "express-rate-limit";
import { z } from "zod";

import {
    searchDictionary,
    getDictionaryStats,
    getDictionarySources,
    getGlossLanguages,
    getConcept,
    getConceptWords,
    isDictionaryAvailable
} from "../services/dictionary.service.js";

const router = Router();

export const dictionaryRateLimit = rateLimit({
    windowMs: 60_000,
    limit: 300,
    standardHeaders: "draft-7",
    legacyHeaders: false,
    message: { error: { code: "DICTIONARY_RATE_LIMIT", message: "Try again shortly." } }
});


export const searchSchema = z.object({

    q: z.string().trim().min(1).max(200),

    field: z.enum([
        "word",
        "gloss"
    ]).default("word"),

    mode: z.enum([
        "exact",
        "prefix",
        "contains"
    ]).default("exact"),

    variety: z.string()
        .max(64)
        .optional(),

    glossLanguage: z.string().regex(/^[a-z]{2,3}$/).optional(),

    limit: z.coerce.number()
        .int()
        .min(1)
        .max(200)
        .default(50),

    offset: z.coerce.number()
        .int()
        .min(0)
        .max(10000)
        .default(0),

    verified: z.enum([
        "true",
        "false"
    ]).default("false")
        .transform(value => value === "true")
}).strict();

router.use(dictionaryRateLimit);

router.use((req, res, next) => {

    if (!isDictionaryAvailable()) {

        res.status(503).json({
            error: {
                code: "DICTIONARY_UNAVAILABLE",
                message: "Dictionary is unavailable."
            }
        });

        return;
    }

    next();
});

router.get("/sources", (req, res) => {
    res.json({ data: getDictionarySources() });
});

router.get("/stats", (req, res) => {

    res.json({
        data: getDictionaryStats()
    });
});

router.get("/search", (req, res) => {

    const parsed = searchSchema.safeParse(
        req.query
    );

    if (!parsed.success) {

        res.status(400).json({
            error: {
                code: "INVALID_SEARCH",
                message: "Invalid search parameters",
                details: parsed.error.issues
            }
        });

        return;
    }

    const options = parsed.data;
    if (options.field === "gloss" && options.glossLanguage &&
        !getGlossLanguages().includes(options.glossLanguage)) {
        res.status(400).json({ error: { code: "INVALID_SEARCH", message: "Unsupported gloss language" } });
        return;
    }

    const response = searchDictionary({
        query: options.q,
        languageId: "lez",
        varietyId: options.variety,
        field: options.field,
        glossLanguage: options.glossLanguage,
        mode: options.mode,
        limit: options.limit,
        offset: options.offset,
        verifiedOnly: options.verified
    });

    res.json({
        data: response.results,
        meta: {
            query: response.query,
            glossLanguage: options.field === "gloss" ? options.glossLanguage : undefined,
            ...response.meta
        }
    });
});

router.get("/concepts/:id", (req, res) => {

    const concept = getConcept(req.params.id);

    if (!concept) {

        res.status(404).json({
            error: {
                code: "CONCEPT_NOT_FOUND",
                message: "Concept not found."
            }
        });

        return;
    }

    res.json({
        data: {
            concept,
            words: getConceptWords(req.params.id)
        }
    });
});

export default router;

