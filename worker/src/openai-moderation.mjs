// OpenAI Moderation API adapter. Accepts a previously validated image data URL;
// source archives and metadata are never modified or returned to the provider.
export const MODERATION_REQUEST_TIMEOUT_MS = 8_000;
const IMAGE_CATEGORIES = [
  "sexual",
  "self-harm",
  "self-harm/intent",
  "self-harm/instructions",
  "violence",
  "violence/graphic"
];
const CHILD_CATEGORY = "sexual/minors";

const result = (status, reason = null) => ({ approved: status === "approved", status, reason });

function validScore(value) {
  return typeof value === "number" && Number.isFinite(value) && value >= 0 && value <= 1;
}

export async function moderateImageOpenAI(apiKey, dataUrl, fetcher = fetch) {
  if (typeof apiKey !== "string" || !apiKey.trim() ||
      typeof dataUrl !== "string" || !/^data:image\/[a-z0-9.+-]+;base64,[A-Za-z0-9+/]+=*$/i.test(dataUrl)) {
    return result("unavailable", "moderation-unavailable");
  }
  try {
    const response = await fetcher("https://api.openai.com/v1/moderations", {
      method: "POST",
      signal: AbortSignal.timeout(MODERATION_REQUEST_TIMEOUT_MS),
      headers: { Authorization: `Bearer ${apiKey}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        model: "omni-moderation-latest",
        input: [{ type: "image_url", image_url: { url: dataUrl } }]
      })
    });
    if (!response?.ok) return result("unavailable", "moderation-unavailable");
    const body = await response.json();
    const item = body?.results?.[0];
    if (!item || typeof item.flagged !== "boolean" ||
        !item.categories || typeof item.categories !== "object" ||
        !item.category_scores || typeof item.category_scores !== "object" ||
        !item.category_applied_input_types || typeof item.category_applied_input_types !== "object") {
      return result("unavailable", "moderation-unavailable");
    }
    for (const category of IMAGE_CATEGORIES) {
      const applied = item.category_applied_input_types[category];
      if (typeof item.categories[category] !== "boolean" || !validScore(item.category_scores[category]) ||
          !Array.isArray(applied) || !applied.includes("image")) {
        return result("unavailable", "moderation-unavailable");
      }
    }
    if (typeof item.categories[CHILD_CATEGORY] !== "boolean" || !validScore(item.category_scores[CHILD_CATEGORY])) {
      return result("unavailable", "moderation-unavailable");
    }

    // OpenAI documents sexual/minors as text-only for omni-moderation-latest.
    // Do not treat an unassessed child-safety category as a clean image result.
    const childApplied = item.category_applied_input_types[CHILD_CATEGORY];
    if (!Array.isArray(childApplied)) return result("unavailable", "moderation-unavailable");

    const reasons = [
      ["sexual/minors", "child-protection"],
      ["sexual", "sexual-content"],
      ["violence/graphic", "graphic-violence"],
      ["self-harm", "unsafe-content"],
      ["self-harm/intent", "unsafe-content"],
      ["self-harm/instructions", "unsafe-content"],
      ["violence", "unsafe-content"]
    ];
    const triggered = reasons.find(([category]) => item.categories[category] === true);
    if (item.flagged || triggered) {
      return result("blocked", triggered?.[1] || "unsafe-content");
    }
    if (!childApplied.includes("image")) return result("review", "child-protection-review");

    // Do not map OpenAI category scores to the former provider's confidence or
    // safe-probability threshold. OpenAI's own category flags determine the
    // classification; scores are schema-validated only, not re-thresholded.
    return result("approved");
  } catch {
    // Never expose provider bodies, API errors, or credentials in logs/responses.
    return result("unavailable", "moderation-unavailable");
  }
}
