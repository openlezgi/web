
import { getDatabase } from "../database/index.js";

import type {
    ContributionStatus
} from "../types/contribution.js";


export async function listContributions(
    status: ContributionStatus,
    limit = 25,
    offset = 0
) {

    const database = getDatabase();

    const result = await database.query(
        `
        SELECT
            id,
            source_language AS "sourceLanguage",
            target_language AS "targetLanguage",

            source_text AS "sourceText",
            target_text AS "targetText",

            normalized_source AS "normalizedSource",
            normalized_target AS "normalizedTarget",

            dialect,
            status,
            license,

            consent_version AS "consentVersion",
            created_at AS "createdAt",
            reviewed_at AS "reviewedAt",
            review_notes AS "reviewNotes"

        FROM contributions

        WHERE status = $1

        ORDER BY created_at ASC, id ASC

        LIMIT $2 OFFSET $3
        `,
        [status, limit, offset]
    );

    return result.rows;
}


export async function getModerationStats() {

    const database = getDatabase();

    const result = await database.query(`
        SELECT

            COUNT(*)::int AS total,

            COUNT(*) FILTER (
                WHERE status = 'pending'
            )::int AS pending,

            COUNT(*) FILTER (
                WHERE status = 'approved'
            )::int AS approved,

            COUNT(*) FILTER (
                WHERE status = 'rejected'
            )::int AS rejected

        FROM contributions
    `);

    return result.rows[0];
}


export async function reviewContribution(
    id: string,
    decision: "approved" | "rejected",
    notes?: string
): Promise<boolean> {

    const database = getDatabase();

    const result = await database.query(
        `
        UPDATE contributions

        SET
            status = $2,
            reviewed_at = NOW(),
            review_notes = $3

        WHERE id = $1
            AND status = 'pending'

        RETURNING id
        `,
        [
            id,
            decision,
            notes || null
        ]
    );

    return result.rowCount === 1;
}

