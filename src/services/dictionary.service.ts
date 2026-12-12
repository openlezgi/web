
import {
    Dictionary
} from "@openlezgi/data";

import type {
    SearchOptions
} from "@openlezgi/data";

import { performance } from "node:perf_hooks";
import { resolve } from "node:path";

import { env } from "../config/env.js";

let dictionary: Dictionary | undefined;

export function initializeDictionary(): void {

    if (!env.DICTIONARY_ENABLED) {
        console.log("Dictionary disabled.");
        return;
    }

    if (
        env.NODE_ENV !== "development" ||
        !["127.0.0.1", "::1"].includes(env.HOST)
    ) {
        throw new Error(
            "Unreviewed dictionary data must remain local."
        );
    }

    const started = performance.now();

    dictionary = Dictionary.fromFile(
        resolve(env.DICTIONARY_DATA_PATH)
    );

    console.log(
        `Dictionary initialized in ${
            (performance.now() - started).toFixed(2)
        } ms`
    );

    console.table(dictionary.getStats());
}

export function isDictionaryAvailable(): boolean {
    return dictionary !== undefined;
}

function getDictionary(): Dictionary {

    if (!dictionary) {
        throw Object.assign(
            new Error("Dictionary unavailable"),
            { status: 503 }
        );
    }

    return dictionary;
}

export function searchDictionary(
    options: SearchOptions
) {
    return getDictionary().search(options);
}

export function getDictionaryStats() {
    return getDictionary().getStats();
}

export function getConcept(id: string) {
    return getDictionary().getConcept(id);
}

export function getConceptWords(id: string) {
    return getDictionary().getConceptWords(id);
}

