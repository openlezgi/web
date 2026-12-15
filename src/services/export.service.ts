
import type { Pool } from "pg";
import { getDatabase } from "../database/index.js";

export interface ApprovedContribution {
    id: string;
    sourceLanguage: string;
    targetLanguage: string;
    sourceText: string;
    targetText: string;
    dialect: string | null;
    license: string;
    consentVersion: string;
    createdAt: Date;
    reviewedAt: Date;
}

export async function getApprovedContributions(database: Pick<Pool, "query"> = getDatabase()):
    Promise<ApprovedContribution[]> {

    const result = await database.query(`
        SELECT
            id,

            source_language AS "sourceLanguage",
            target_language AS "targetLanguage",

            normalized_source AS "sourceText",
            normalized_target AS "targetText",

            dialect,
            license,

            consent_version AS "consentVersion",
            created_at AS "createdAt",
            reviewed_at AS "reviewedAt"

        FROM community_export_records

        ORDER BY created_at ASC, id ASC
    `);

    return result.rows;
}

