
import { Router } from "express";
import {
    getLanguages,
    getLanguage
} from "../services/language.service.js";
import dictionaryRouter from "./dictionary.api.js";

const router = Router();

router.use("/dictionary", dictionaryRouter);

router.get("/", (req, res) => {
    res.json({
        name: "OpenLezgi API",
        version: "v1",
        endpoints: {
            status: "/api/v1/status",
            languages: "/api/v1/languages",
            language: "/api/v1/languages/:code",
            dictionarySearch: "/api/v1/dictionary/search",
            dictionarySources: "/api/v1/dictionary/sources"
        }
    });
});

router.get("/status", (req, res) => {
    res.json({
        status: "online",
        version: "0.1.0"
    });
});

router.get("/languages", (req, res) => {
    const languages = getLanguages();

    res.json({
        data: languages,
        meta: {
            total: languages.length
        }
    });
});

router.get("/languages/:code", (req, res) => {
    const language = getLanguage(
        req.params.code
    );

    if (!language) {
        res.status(404).json({
            error: {
                code: "LANGUAGE_NOT_FOUND",
                message: "Language not found"
            }
        });

        return;
    }

    res.json({
        data: language
    });
});

export default router;
