import { Router } from "express";
import {
    getLanguages
} from "../services/language.service.js";
import {
    searchDictionary,
    isDictionaryAvailable,
    getDictionaryStats,
    getDictionarySources,
    getGlossLanguages,
    getDictionaryAttribution,
    type DictionarySearchResult
} from "../services/dictionary.service.js";

import { dictionaryRateLimit, searchSchema } from "./dictionary.api.js";

import { env } from "../config/env.js";
import { database } from "../database/index.js";

import {
    CONSENT_VERSION,
    RIGHTS_TEXT,
    CONSENT_TEXT,
    TURNSTILE_ACTION,
    TURNSTILE_ORIGIN
} from "../config/contributions.js";

const router = Router();

router.get("/", (req, res) => {
    res.render("pages/home", {
        title: "Home",
        page: "home",
        languages: getLanguages()
    });
});


router.get("/dictionary", (req, res, next) => {
    if (req.query.q === undefined) next();
    else dictionaryRateLimit(req, res, next);
}, (req, res) => {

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

    const glossLanguages = getGlossLanguages();
    const glossLanguage = typeof req.query.glossLanguage === "string" ? req.query.glossLanguage : "";
    const limit = 20;

    let offset = 0;
    let total = 0;
    let elapsedMs = 0;

    let results: DictionarySearchResult[] = [];
    let error: string | undefined;

    if (available && req.query.q !== undefined && (query.trim() || typeof req.query.q !== "string")) {

        const parsed = searchSchema.safeParse({
            q: req.query.q,
            field: req.query.field ?? field,
            mode: req.query.mode ?? mode,
            variety: req.query.variety === "" ? undefined : req.query.variety,
            glossLanguage: req.query.glossLanguage === "" ? undefined : req.query.glossLanguage,
            limit,
            offset: req.query.offset ?? 0
        });

        if (!parsed.success || (parsed.data.field === "gloss" && parsed.data.glossLanguage &&
            !glossLanguages.includes(parsed.data.glossLanguage))) {

            error = "Invalid search parameters.";

        } else {

            const options = parsed.data;

            offset = options.offset;

            const response = searchDictionary({
                query: options.q,
                field: options.field,
                glossLanguage: options.glossLanguage,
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

        if (field === "gloss" && glossLanguage) params.set("glossLanguage", glossLanguage);

        if (variety) {
            params.set("variety", variety);
        }

        return `/dictionary?${params.toString()}`;
    }

    res.status(!available ? 503 : error ? 400 : 200).render(
        "pages/dictionary",
        {
            title: "Dictionary",
            page: "dictionary",

            available,
            dictionarySources: getDictionarySources(),
            glossLanguages,
            glossLanguage,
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


router.get("/dictionary/sources", (req, res) => {
    res.render("pages/dictionary-sources", {
        title: "Dictionary sources and licensing",
        page: "dictionary",
        sources: getDictionarySources()
    });
});

router.get("/dictionary/attribution", (req, res) => {
    const source = typeof req.query.source === "string" ? req.query.source : "northeuralex";
    const attribution = getDictionaryAttribution(source);
    if (attribution === undefined) {
        res.sendStatus(404);
        return;
    }
    res.type("text/plain").send(attribution);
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

router.get("/privacy", (req, res) => {
    res.render("pages/privacy", { title: "Privacy", page: "privacy" });
});
router.get("/contribute/terms", (req, res) => {
    res.render("pages/contribution-terms", { title: "Contribution terms", page: "contribution-terms" });
});

router.get("/contribute", (req, res) => {

    res.render("pages/contribute", {
        title: "Contribute",
        page: "contribute",

        available:
            env.CONTRIBUTIONS_ENABLED &&
            database !== null,

        consentVersion: CONSENT_VERSION,
        rightsText: RIGHTS_TEXT,
        consentText: CONSENT_TEXT,
        turnstile: env.TURNSTILE_ENABLED
            ? {
                siteKey: env.TURNSTILE_SITE_KEY,
                action: TURNSTILE_ACTION,
                scriptUrl: `${TURNSTILE_ORIGIN}/turnstile/v0/api.js?render=explicit`
            }
            : null
    });
});

export default router;
