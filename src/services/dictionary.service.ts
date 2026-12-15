import { Dictionary } from "@openlezgi/data";
import type { Concept, LexicalDataset, Provenance, SearchOptions } from "@openlezgi/data";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { gunzipSync } from "node:zlib";
import { z } from "zod";

import { dictionarySources } from "../config/dictionary-sources.js";
import { env } from "../config/env.js";

const bundleRoot = new URL("../../vendor/", import.meta.url);
const manifestSchema = z.object({
    target: z.string(),
    license: z.string().optional(),
    datasetChecksum: z.string().regex(/^[a-f0-9]{64}$/),
    sources: z.tuple([z.object({
        sourceId: z.string(),
        sourceVersionId: z.string(),
        license: z.string(),
        observations: z.number().int().positive()
    })])
});

type DictionarySource = typeof dictionarySources[number];

let dictionary: Dictionary | undefined;
let publicDataset = false;
const glossDictionaries = new Map<string, Dictionary>();
const conceptVariants = new Map<string, Concept[]>();

function recordMatchesSource(record: Provenance, source: DictionarySource) {
    return record.sourceId === source.sourceId &&
        record.sourceVersionId === source.sourceVersionId;
}

function readBundle(root: URL, source: DictionarySource): LexicalDataset {
    const directory = new URL(`${source.sourceId}/`, root);
    const manifest = manifestSchema.parse(JSON.parse(readFileSync(new URL("manifest.json", directory), "utf8")));
    const [entry] = manifest.sources;
    if (manifest.target !== source.target || entry.license !== source.license ||
        (manifest.license && manifest.license !== source.license) ||
        (source.target === "public-sharealike" && manifest.license !== source.license) ||
        !recordMatchesSource(entry, source)) {
        throw new Error(`Unexpected dictionary license or source for ${source.sourceId}.`);
    }

    const attribution = readFileSync(new URL("ATTRIBUTION.md", directory), "utf8");
    if (!attribution.includes(source.licenseUrl)) {
        throw new Error(`Dictionary attribution missing its license for ${source.sourceId}.`);
    }

    const bytes = gunzipSync(readFileSync(new URL("dataset.json.gz", directory)), {
        maxOutputLength: 24 * 1024 * 1024
    });
    if (createHash("sha256").update(bytes).digest("hex") !== manifest.datasetChecksum) {
        throw new Error(`Dictionary checksum mismatch for ${source.sourceId}.`);
    }

    const data: LexicalDataset = JSON.parse(bytes.toString("utf8"));
    const validProvenance = (item: { provenance: Provenance[] }) =>
        item.provenance.length > 0 && item.provenance.every(record =>
            recordMatchesSource(record, source) &&
            Boolean(record.originalRecordId) &&
            (record.derivedFrom?.length ?? 0) === 0
        );
    if (data.observations.length !== entry.observations ||
        !data.observations.every(validProvenance) || !data.concepts.every(validProvenance)) {
        throw new Error(`Dictionary provenance mismatch for ${source.sourceId}.`);
    }
    return data;
}

function indexDictionary(datasets: LexicalDataset[]) {
    conceptVariants.clear();
    glossDictionaries.clear();
    const observations = datasets.flatMap(dataset => dataset.observations);
    for (const { concepts } of datasets) {
        for (const concept of concepts) {
            const variants = conceptVariants.get(concept.id) ?? [];
            variants.push(concept);
            conceptVariants.set(concept.id, variants);
        }
    }

    const data = {
        specificationVersion: datasets[0]!.specificationVersion,
        observations,
        concepts: [...conceptVariants.values()].map(variants => variants[0]!)
    };
    const languages = new Set(observations.flatMap(entry => entry.glosses.map(gloss => gloss.languageId)));
    dictionary = new Dictionary(data);
    for (const language of languages) {
        // The engine indexes gloss text. Select the language before ranking and pagination.
        glossDictionaries.set(language, languages.size === 1 ? dictionary : new Dictionary({
            ...data,
            observations: observations.map(entry => ({
                ...entry,
                glosses: entry.glosses.filter(gloss => gloss.languageId === language)
            }))
        }));
    }
}

export function initializeDictionary(root = bundleRoot): void {
    if (!env.DICTIONARY_ENABLED) return;

    if (env.DICTIONARY_DATA_PATH) {
        if (env.NODE_ENV !== "development" || !["127.0.0.1", "::1"].includes(env.HOST)) {
            throw new Error("A custom dictionary dataset requires loopback development.");
        }
        indexDictionary([JSON.parse(readFileSync(resolve(env.DICTIONARY_DATA_PATH), "utf8"))]);
        return;
    }

    try {
        const datasets = dictionarySources.map(source => readBundle(root, source));
        indexDictionary(datasets);
        publicDataset = true;
    } catch (error) {
        dictionary = undefined;
        publicDataset = false;
        conceptVariants.clear();
        glossDictionaries.clear();
        console.error("Public dictionary unavailable:", error instanceof Error ? error.message : error);
    }
}

export function isDictionaryAvailable(): boolean {
    return dictionary !== undefined;
}

export function getDictionarySources() {
    return publicDataset ? dictionarySources : [];
}

export function getDictionaryAttribution(sourceId = "northeuralex") {
    if (!dictionarySources.some(source => source.sourceId === sourceId)) return undefined;
    try {
        return readFileSync(new URL(`${sourceId}/ATTRIBUTION.md`, bundleRoot), "utf8");
    } catch (error) {
        if (error instanceof Error && "code" in error && error.code === "ENOENT") return undefined;
        throw error;
    }
}

export function getGlossLanguages() {
    return [...glossDictionaries.keys()].sort();
}

function getDictionary(): Dictionary {
    if (!dictionary) {
        throw Object.assign(new Error("Dictionary unavailable"), { status: 503 });
    }
    return dictionary;
}

function annotate<T extends { provenance: Provenance[] }>(entry: T) {
    return {
        ...entry,
        provenance: entry.provenance.map(record => {
            const source = dictionarySources.find(item => recordMatchesSource(record, item));
            if (!source) return record;
            const contribution = source.sourceId === "ids"
                ? /^(64|65|165)-/.exec(record.originalRecordId ?? "")?.[1]
                : undefined;
            return {
                ...record,
                source,
                originalSourceUrl: contribution ? `https://ids.clld.org/contributions/${contribution}` : source.sourceUrl
            };
        })
    };
}

function annotateResult(entry: ReturnType<Dictionary["getConceptWords"]>[number]) {
    return { ...annotate(entry), origin: "imported" as const };
}

export type DictionarySearchResult = ReturnType<typeof searchDictionary>["results"][number];

export function searchDictionary(options: SearchOptions & { glossLanguage?: string }) {
    const { glossLanguage, ...search } = options;
    const selected = search.field === "gloss" && glossLanguage
        ? glossDictionaries.get(glossLanguage)
        : getDictionary();
    if (!selected) {
        throw Object.assign(new Error("Unsupported gloss language"), { status: 400 });
    }
    const response = selected.search(search);
    return { ...response, results: response.results.map(annotateResult) };
}

export function getDictionaryStats() {
    return { ...getDictionary().getStats(), glossLanguages: getGlossLanguages() };
}

export function getConcept(id: string) {
    const variants = conceptVariants.get(id);
    return variants && { ...annotate(variants[0]!), variants: variants.map(annotate) };
}

export function getConceptWords(id: string) {
    return getDictionary().getConceptWords(id).map(annotateResult);
}
