import { createHash } from "node:crypto";
import type { ApprovedContribution } from "./export.service.js";

function sha256(text: string): string {

    return createHash("sha256")
        .update(text)
        .digest("hex");
}


function jsonl(records: unknown[]): string {

    return records.length
        ? records.map(record =>
            JSON.stringify(record)
        ).join("\n") + "\n"
        : "";
}


export function buildCommunityExport(contributions: ApprovedContribution[], exportedAt: string) {
    const version = exportedAt.replace(/[:.]/g, "-");
    const seen = new Set<string>();

    const pairs = [];

    const examples = [];

    const directions: Record<string, number> = {};

    for (const entry of contributions) {

        const key = sha256(
            JSON.stringify([
                [
                    entry.sourceLanguage,
                    entry.sourceText
                ],
                [
                    entry.targetLanguage,
                    entry.targetText
                ]
            ].sort((a, b) =>
                a[0].localeCompare(b[0])
            ))
        );

        if (seen.has(key)) continue;

        seen.add(key);

        const pairId = `community:${key}`;

        pairs.push({
            id: pairId,
            contributionId: entry.id,

            languageA: entry.sourceLanguage,
            languageB: entry.targetLanguage,

            textA: entry.sourceText,
            textB: entry.targetText,

            corpusId: "community",
            source: `community:${entry.id}`,

            dialect: entry.dialect,
            license: entry.license,
            consentVersion: entry.consentVersion,

            createdAt: entry.createdAt,
            reviewedAt: entry.reviewedAt
        });

        const translations = [
            {
                id: `${pairId}:ab`,
                pairId,

                sourceLanguage: entry.sourceLanguage,
                targetLanguage: entry.targetLanguage,

                sourceText: entry.sourceText,
                targetText: entry.targetText,

                corpusId: "community",
                source: `community:${entry.id}`,
                license: entry.license
            },
            {
                id: `${pairId}:ba`,
                pairId,

                sourceLanguage: entry.targetLanguage,
                targetLanguage: entry.sourceLanguage,

                sourceText: entry.targetText,
                targetText: entry.sourceText,

                corpusId: "community",
                source: `community:${entry.id}`,
                license: entry.license
            }
        ];

        for (const example of translations) {

            examples.push(example);

            const direction =
                `${example.sourceLanguage}-${example.targetLanguage}`;

            directions[direction] =
                (directions[direction] ?? 0) + 1;
        }
    }

    const pairData = jsonl(pairs);

    const translationData = jsonl(examples);

    const manifest = {
        name: "OpenLezgi Community Corpus",
        version,

        schemaVersion: 1,
        license: "CC0-1.0",
        exportedAt,

        statistics: {
            approvedContributions: contributions.length,
            uniquePairs: pairs.length,
            duplicates: contributions.length - pairs.length,
            translationExamples: examples.length,
            directions
        },

        files: {
            "pairs.jsonl": {
                sha256: sha256(pairData)
            },
            "translations.jsonl": {
                sha256: sha256(translationData)
            }
        }
    };

    return { pairData, translationData, manifest };
}
