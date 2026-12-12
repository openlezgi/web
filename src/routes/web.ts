import { Router } from "express";
import {
    getLanguages
} from "../services/language.service.js";

const router = Router();

router.get("/", (req, res) => {
    res.render("pages/home", {
        title: "Home",
        page: "home",
        languages: getLanguages()
    });
});

router.get("/dictionary", (req, res) => {
    res.render("pages/dictionary", {
        title: "Dictionary",
        page: "dictionary",
        languages: getLanguages()
    });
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
