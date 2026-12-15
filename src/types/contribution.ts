
export type ContributionLanguage =
    | "lez"
    | "ru"
    | "az"
    | "en";

export type ContributionStatus =
    | "pending"
    | "approved"
    | "rejected";

export interface ContributionInput {
    sourceLanguage: ContributionLanguage;
    targetLanguage: ContributionLanguage;

    sourceText: string;
    targetText: string;

    dialect?: string;

    rightsConfirmed: boolean;
    trainingConsent: boolean;
    consentVersion: string;
}

export interface Contribution {
    id: string;

    sourceLanguage: ContributionLanguage;
    targetLanguage: ContributionLanguage;

    sourceText: string;
    targetText: string;

    status: ContributionStatus;
    license: string;

    createdAt: string;
}

