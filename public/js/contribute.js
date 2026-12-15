
const form = document.getElementById("contribution-form");

const sourceLanguage =
    document.getElementById("source-language");

const targetLanguage =
    document.getElementById("target-language");

const sourceText =
    document.getElementById("source-text");

const targetText =
    document.getElementById("target-text");

const sourceCount =
    document.getElementById("source-count");

const targetCount =
    document.getElementById("target-count");

const rights =
    document.getElementById("rights-confirmed");

const consent =
    document.getElementById("training-consent");

const dialect =
    document.getElementById("dialect");

const submitButton =
    document.getElementById("submit-contribution");

const message =
    document.getElementById("contribution-message");

const turnstileContainer =
    document.getElementById("contribution-turnstile");

const turnstileStatus =
    document.getElementById("turnstile-status");

let turnstileWidgetId;
let turnstileToken;
let submitting = false;


function validLanguages() {

    return (
        sourceLanguage.value !== targetLanguage.value &&
        (
            sourceLanguage.value === "lez" ||
            targetLanguage.value === "lez"
        )
    );
}


function updateLanguageOptions() {

    for (const option of sourceLanguage.options) {

        option.disabled =
            option.value === targetLanguage.value ||
            (
                targetLanguage.value !== "lez" &&
                option.value !== "lez"
            );
    }

    for (const option of targetLanguage.options) {

        option.disabled =
            option.value === sourceLanguage.value ||
            (
                sourceLanguage.value !== "lez" &&
                option.value !== "lez"
            );
    }
}


function updateForm() {

    updateLanguageOptions();

    sourceCount.textContent =
        `${sourceText.value.length} / 1000`;

    targetCount.textContent =
        `${targetText.value.length} / 1000`;

    submitButton.disabled =
        submitting ||
        (turnstileContainer !== null && !turnstileToken) ||
        !validLanguages() ||
        !sourceText.value.trim() ||
        !targetText.value.trim() ||
        sourceText.value.length > 1000 ||
        targetText.value.length > 1000 ||
        !rights.checked ||
        !consent.checked;
}

function updateSecurityCheck(token, status = "") {

    turnstileToken = token;
    turnstileStatus.textContent = status;
    turnstileStatus.hidden = status === "";
    updateForm();
}

function initializeSecurityCheck() {

    if (!turnstileContainer) return;

    const unavailable = () => {
        updateSecurityCheck(
            undefined,
            "The security check is unavailable. Reload the page if it does not retry."
        );
        return true;
    };

    if (!window.turnstile) {
        unavailable();
        return;
    }

    // The deferred Turnstile script runs before this deferred script.
    try {
        turnstileWidgetId = window.turnstile.render(turnstileContainer, {
            sitekey: turnstileContainer.dataset.siteKey,
            action: turnstileContainer.dataset.action,
            size: turnstileContainer.clientWidth < 300 ? "compact" : "flexible",
            "response-field": false,
            callback: token => updateSecurityCheck(token),
            "expired-callback": () => updateSecurityCheck(
                undefined,
                "The security check expired. Please complete it again."
            ),
            "error-callback": unavailable,
            "timeout-callback": () => updateSecurityCheck(
                undefined,
                "The security check timed out. Please complete it again."
            )
        });
    } catch {
        unavailable();
    }
}


function showMessage(text, type) {

    message.textContent = text;
    message.dataset.type = type;
    message.hidden = false;
}


function clearMessage() {

    message.hidden = true;
    message.textContent = "";
}


sourceLanguage.addEventListener("change", () => {
    clearMessage();
    updateForm();
});

targetLanguage.addEventListener("change", () => {
    clearMessage();
    updateForm();
});


document
    .getElementById("swap-languages")
    .addEventListener("click", () => {

        const previousLanguage = sourceLanguage.value;
        const previousText = sourceText.value;

        sourceLanguage.value = targetLanguage.value;
        targetLanguage.value = previousLanguage;

        sourceText.value = targetText.value;
        targetText.value = previousText;

        clearMessage();
        updateForm();
    });


form.addEventListener("input", updateForm);
form.addEventListener("change", updateForm);


async function updateStats() {

    try {

        const response = await fetch(
            "/api/v1/contributions/stats"
        );

        if (!response.ok) return;

        const result = await response.json();

        document.getElementById(
            "total-contributions"
        ).textContent = Number(
            result.data.total
        ).toLocaleString();

        document.getElementById(
            "approved-contributions"
        ).textContent = Number(
            result.data.approved
        ).toLocaleString();

    } catch {
        // Statistics are optional.
    }
}


form.addEventListener("submit", async event => {

    event.preventDefault();

    if (submitButton.disabled || submitting) return;

    clearMessage();

    submitting = true;

    submitButton.textContent = "Submitting...";

    const contribution = {

        sourceLanguage: sourceLanguage.value,
        targetLanguage: targetLanguage.value,

        sourceText: sourceText.value.trim(),
        targetText: targetText.value.trim(),

        dialect: dialect.value || undefined,

        rightsConfirmed: rights.checked,
        trainingConsent: consent.checked,

        consentVersion: form.dataset.consentVersion,
        turnstileToken
    };

    const controls = Array.from(form.elements);

    controls.forEach(control => {
        control.disabled = true;
    });

    try {

        const response = await fetch(
            "/api/v1/contributions",
            {
                method: "POST",

                headers: {
                    "Content-Type": "application/json"
                },

                body: JSON.stringify(contribution)
            }
        );

        const result = await response.json();

        if (!response.ok) {

            const text =
                result.error?.message ||
                result.error?.details?.[0]?.message ||
                "Unable to submit contribution.";

            showMessage(text, "error");

            return;
        }

        sourceText.value = "";
        targetText.value = "";

        rights.checked = false;
        consent.checked = false;

        showMessage(
            "Thank you! Your contribution has been " +
            "submitted and is awaiting review.",
            "success"
        );

        updateStats();

    } catch {

        showMessage(
            "Unable to reach the server. " +
            "Please try again.",
            "error"
        );

    } finally {

        controls.forEach(control => {
            control.disabled = false;
        });

        submitting = false;

        submitButton.textContent =
            "Submit contribution";

        if (turnstileWidgetId !== undefined) {
            updateSecurityCheck(undefined, "Refreshing security check…");
            window.turnstile.reset(turnstileWidgetId);
        }

        updateForm();
    }
});


updateForm();
initializeSecurityCheck();
updateStats();

