// OpenAI Moderation API adapter. It accepts an already-verified image data URL;
// it never rewrites stored photo bytes or returns provider text to callers.
export const MODERATION_SCORE_REVIEW_BOUNDARY = 0.82;
const REVIEWED_CATEGORIES = ["sexual", "sexual/minors", "violence/graphic"];

const result = (status, reason = null) => ({
  approved: status === "approved",
  status,
  reason
});

export async function moderateImageOpenAI(apiKey, dataUrl, fetcher = fetch, options = {}) {
  if (typeof apiKey !== "string" || !apiKey.trim() ||
      typeof dataUrl !== "string" || !/^data:image\/[a-z0-9.+-]+;base64,[A-Za-z0-9+/]+=*$/i.test(dataUrl)) {
    return result("unavailable", "moderation-unavailable");
  }
  try {
    const response = await fetcher("https://api.openai.com/v1/moderations", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${apiKey}`,
        "Content-Type": "application/json"
      },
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
        !item.category_scores || typeof item.category_scores !== "object") {
      return result("unavailable", "invalid-moderation-result");
    }
    if (REVIEWED_CATEGORIES.some(category => typeof item.categories[category] !== "boolean")) {
      return result("unavailable", "invalid-moderation-result");
    }
    const relevantScores = REVIEWED_CATEGORIES.map(category => item.category_scores[category]);
    if (relevantScores.some(score => typeof score !== "number" || !Number.isFinite(score) || score < 0 || score > 1)) {
      return result("unavailable", "invalid-moderation-result");
    }
    if (item.flagged || item.categories["sexual/minors"] === true ||
        item.categories["violence/graphic"] === true || item.categories.sexual === true) {
      return result("blocked", "provider-flagged");
    }
    // Preserve the established strict review boundary: high-risk scores are never
    // silently approved. Scores are not a semantic replacement for the former
    // provider's confidence; borderline material therefore goes to human review.
    const configuredSafeThreshold = options.policyMode === "uat_family"
      ? Number(options.minSafeProbability ?? 0.65)
      : MODERATION_SCORE_REVIEW_BOUNDARY;
    if (!Number.isFinite(configuredSafeThreshold) || configuredSafeThreshold < 0 || configuredSafeThreshold > 1) {
      return result("unavailable", "invalid-moderation-policy");
    }
    const reviewBoundary = 1 - configuredSafeThreshold;
    if (relevantScores.some(score => score >= reviewBoundary)) {
      return result("review", "uncertain-content");
    }
    return result("approved");
  } catch {
    return result("unavailable", "moderation-unavailable");
  }
}
