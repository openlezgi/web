const northEuraLex = {
    sourceId: "northeuralex",
    sourceVersionId: "northeuralex-a08f4e0bcf82b295",
    revision: "e9a8119f25cf6078299132d8c4e7db338d46ff23",
    name: "NorthEuraLex",
    release: "0.9",
    citation: "Dellert, Daneyko, Münch et al. (2020), NorthEuraLex: a wide-coverage lexical database of Northern Eurasia",
    citationUrl: "https://doi.org/10.1007/s10579-019-09480-6",
    sourceUrl: "https://github.com/lexibank/northeuralex/tree/e9a8119f25cf6078299132d8c4e7db338d46ff23",
    license: "CC-BY-SA-4.0",
    licenseUrl: "https://creativecommons.org/licenses/by-sa/4.0/",
    changes: "OpenLezgi selected Lezgian observations, normalized spellings, derived search forms and reconstructed mapped concepts.",
    licenseEvidenceUrl: "https://github.com/lexibank/northeuralex/issues/16#issuecomment-7693213238",
    attributionUrl: "/dictionary/sources#northeuralex",
    target: "public-sharealike"
} as const;

const ids = {
    sourceId: "ids",
    sourceVersionId: "ids-a7111dca3597c26a",
    revision: "bf6c9f8c7d25c15e61e338f3ed29ae46b844c0f8",
    name: "Intercontinental Dictionary Series",
    release: "2023",
    citation: "Key and Comrie (eds.), Intercontinental Dictionary Series. Lezgian entries by Madzhid Khalilov, with data entry by Stefan Lange.",
    citationUrl: "https://ids.clld.org",
    sourceUrl: "https://github.com/intercontinental-dictionary-series/ids/tree/bf6c9f8c7d25c15e61e338f3ed29ae46b844c0f8",
    license: "CC-BY-4.0",
    licenseUrl: "https://creativecommons.org/licenses/by/4.0/",
    changes: "OpenLezgi extracted Lezgian, Mikrakh and Quba observations, normalized orthography, derived search forms and reconstructed concepts.",
    licenseEvidenceUrl: "https://ids.clld.org/contributions/64",
    attributionUrl: "/dictionary/sources#ids",
    target: "public"
} as const;

export const dictionarySources = [northEuraLex, ids] as const;
