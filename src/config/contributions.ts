
export const CONTRIBUTION_LICENSE = "CC0-1.0";

export const CONSENT_VERSION = "1.0";

export const TURNSTILE_ORIGIN = "https://challenges.cloudflare.com";
export const TURNSTILE_HOSTNAME = "openlezgi.org";
export const TURNSTILE_ACTION = "contribution";

export function isTurnstileTestKey(key?: string): boolean {
    // Covers Cloudflare's documented dummy keys and legacy zero-prefixed keys.
    return /^[0-3]x0{10,}/i.test(key ?? "");
}

export const RIGHTS_TEXT =
    "I confirm that I created these texts or have sufficient " +
    "rights to contribute them under CC0 1.0.";

export const CONSENT_TEXT =
    "I voluntarily dedicate my contribution under CC0 1.0. " +
    "I understand that it may be publicly distributed, " +
    "modified, used commercially, and used to train and " +
    "distribute machine learning models. I understand that " +
    "this dedication is generally irrevocable.";

