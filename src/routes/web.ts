import { Router } from "express";
import {
    getLanguages
} from "../services/language.service.js";
import {
    searchDictionary,
    isDictionaryAvailable,
    getDictionaryStats
} from "../services/dictionary.service.js";

import { searchSchema } from "./dictionary.api.js";

import type {
    DictionaryResult
} from "@openlezgi/data";

const router = Router();

router.get("/", (req, res) => {
    res.render("pages/home", {
        title: "Home",
        page: "home",
        languages: getLanguages()
    });
});


router.get("/dictionary", (req, res) => {

    const available = isDictionaryAvailable();

    const query = typeof req.query.q === "string"
        ? req.query.q
        : "";

    const field = req.query.field === "gloss"
        ? "gloss"
        : "word";

    const mode = req.query.mode === "prefix"
        ? "prefix"
        : req.query.mode === "contains"
            ? "contains"
            : "exact";

    const variety = typeof req.query.variety === "string"
        ? req.query.variety
        : "";

    const limit = 20;

    let offset = 0;
    let total = 0;
    let elapsedMs = 0;

    let results: DictionaryResult[] = [];
    let error: string | undefined;

    if (available && query.trim()) {

        const parsed = searchSchema.safeParse({
            q: query,
            field,
            mode,
            variety: variety || undefined,
            limit,
            offset: req.query.offset ?? 0
        });

        if (!parsed.success) {

            error = "Invalid search parameters.";

        } else {

            const options = parsed.data;

            offset = options.offset;

            const response = searchDictionary({
                query: options.q,
                field: options.field,
                mode: options.mode,
                varietyId: options.variety,
                limit: options.limit,
                offset: options.offset
            });

            results = response.results;

            total = response.meta.total;
            elapsedMs = response.meta.elapsedMs;
        }
    }

    function pageUrl(newOffset: number): string {

        const params = new URLSearchParams({
            q: query,
            field,
            mode,
            offset: String(newOffset)
        });

        if (variety) {
            params.set("variety", variety);
        }

        return `/dictionary?${params.toString()}`;
    }

    res.status(error ? 400 : 200).render(
        "pages/dictionary",
        {
            title: "Dictionary",
            page: "dictionary",

            available,
            query,
            field,
            mode,
            variety,

            results,
            total,
            elapsedMs,
            error,

            offset,
            limit,

            previousUrl: offset > 0
                ? pageUrl(Math.max(0, offset - limit))
                : null,

            nextUrl: offset + limit < total
                ? pageUrl(offset + limit)
                : null,

            stats: available
                ? getDictionaryStats()
                : null
        }
    );
});


router.get("/translator", (req, res) => {
    res.render("pages/translator", {
        title: "Translator",
        page: "translator",
        languages: getLanguages()
    });
});

router.get("/docs", (req, res) => {
    res.render("pages/docs", {
        title: "Documentation",
        page: "docs"
    });
});

export default router;
