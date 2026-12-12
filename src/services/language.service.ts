export interface Language {
    code: string;
    name: string;
    nativeName: string;
    glottocode?: string;
}

const languages: Language[] = [
    {
        code: "lez",
        name: "Lezgian",
        nativeName: "Лезги чӀал",
        glottocode: "lezg1247"
    },
    {
        code: "ru",
        name: "Russian",
        nativeName: "Русский"
    },
    {
        code: "az",
        name: "Azerbaijani",
        nativeName: "Azərbaycan dili"
    },
    {
        code: "en",
        name: "English",
        nativeName: "English"
    }
];

export function getLanguages(): Language[] {
    return languages;
}

export function getLanguage(
    code: string
): Language | undefined {
    return languages.find(
        language => language.code === code
    );
}
