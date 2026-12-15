
import { getDatabase } from "../database/index.js";
import { normalizeText } from "@openlezgi/data";

import {
    CONTRIBUTION_LICENSE,
    CONSENT_VERSION,
    CONSENT_TEXT,
    RIGHTS_TEXT
} from "../config/contributions.js";

import type {
    Contribution,
    ContributionInput,
    ContributionLanguage
} from "../types/contribution.js";


export function normalizeContributionText(
    text: string,
    language: ContributionLanguage
): string {

    let result = text
        .normalize("NFC")
        .replace(/\s+/gu, " ")
        .trim();

    if (language === "lez") {
        result = normalizeText(
            result,
            {
                languageId: "lez",
                script: "Cyrl"
            },
            {
                repairPalochka: true
            }
        ).normalized;
    }

    return result;
}


export class InvalidContributionError extends Error {}

export class DuplicateContributionError extends Error {

    constructor() {
        super("This contribution already exists.");
        this.name = "DuplicateContributionError";
    }
}

export class UsedTurnstileTokenError extends Error {
    constructor() {
        super("This security verification was already used. Complete a new check.");
        this.name = "UsedTurnstileTokenError";
    }
}

export async function createContribution(
    input: ContributionInput,
    turnstileTokenHash: Buffer | null
): Promise<Contribution> {

    if (
        !input.rightsConfirmed ||
        !input.trainingConsent ||
        input.consentVersion !== CONSENT_VERSION
    ) {
        throw new Error("Invalid contribution consent.");
    }

    const database = getDatabase();

    const normalizedSource = normalizeContributionText(
        input.sourceText,
        input.sourceLanguage
    );

    const normalizedTarget = normalizeContributionText(
        input.targetText,
        input.targetLanguage
    );

    if (
        !normalizedSource || !normalizedTarget ||
        normalizedSource.length > 1000 || normalizedTarget.length > 1000 ||
        !/\p{L}/u.test(normalizedSource) || !/\p{L}/u.test(normalizedTarget) ||
        normalizedSource.toLowerCase() === normalizedTarget.toLowerCase() ||
        /[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F\u202A-\u202E\u2066-\u2069]/u.test(input.sourceText + input.targetText)
    ) {
        throw new InvalidContributionError("The texts must be valid, distinct translations.");
    }

    const result = await database.query(
        `
        INSERT INTO contributions (
            source_language,
            target_language,
            source_text,
            target_text,
            normalized_source,
            normalized_target,
            dialect,
            license,
            rights_confirmed,
            training_consent,
            consent_version,
            consent_text,
            turnstile_token_hash
        )

        VALUES (
            $1, $2, $3, $4,
            $5, $6, $7, $8,
            $9, $10, $11, $12, $13
        )

        ON CONFLICT (
            source_language,
            target_language,
            md5(normalized_source),
            md5(normalized_target)
        ) DO NOTHING

        RETURNING
            id,
            source_language AS "sourceLanguage",
            target_language AS "targetLanguage",
            source_text AS "sourceText",
            target_text AS "targetText",
            status,
            license,
            created_at AS "createdAt"
        `,
        [
            input.sourceLanguage,
            input.targetLanguage,

            input.sourceText,
            input.targetText,

            normalizedSource,
            normalizedTarget,

            input.dialect || null,

            CONTRIBUTION_LICENSE,

            input.rightsConfirmed,
            input.trainingConsent,

            CONSENT_VERSION,
            RIGHTS_TEXT + "\n" + CONSENT_TEXT,
            turnstileTokenHash
        ]
    ).catch((error: unknown) => {
        if (error && typeof error === "object" && "code" in error && error.code === "23505" &&
            "constraint" in error && error.constraint === "contributions_canonical_pair_idx") {
            throw new DuplicateContributionError();
        }

        if (
            error && typeof error === "object" &&
            "code" in error && error.code === "23505" &&
            "constraint" in error &&
            error.constraint === "contributions_turnstile_token_idx"
        ) {
            throw new UsedTurnstileTokenError();
        }

        throw error;
    });

    if (result.rows.length === 0) {
        throw new DuplicateContributionError();
    }

    return result.rows[0] as Contribution;
}


export async function getContributionStats() {

    const database = getDatabase();

    const result = await database.query(`
        SELECT
            COUNT(*)::int AS total,

            COUNT(*) FILTER (
                WHERE status = 'approved'
            )::int AS approved

        FROM contributions
    `);

    return result.rows[0];
}

