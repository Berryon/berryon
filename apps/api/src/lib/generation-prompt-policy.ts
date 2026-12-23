import {
  type ContentModerationBlockCategory,
  getSecurityPolicyOverrides,
} from "./security-policy-registry";

export const GENERATION_PROMPT_POLICY_VERSION = "oss-default";

export type GenerationPromptBlockCategory = ContentModerationBlockCategory;

export function getGenerationPromptPolicyVersion(): string {
  return (
    getSecurityPolicyOverrides().contentModeration?.policyVersion ??
    GENERATION_PROMPT_POLICY_VERSION
  );
}

export function extractGenerationPromptTexts(
  request: unknown,
  mode: "lexical" | "moderation" = "lexical",
): string[] {
  if (!request || typeof request !== "object") return [];
  const fields = request as Record<string, unknown>;
  const payload =
    fields.payload && typeof fields.payload === "object"
      ? (fields.payload as Record<string, unknown>)
      : fields;
  const prompt = typeof payload.prompt === "string" ? payload.prompt : "";
  const negativePrompt = typeof payload.negativePrompt === "string" ? payload.negativePrompt : "";
  if (mode === "moderation") {
    return [negativePrompt.trim() ? `${prompt}\n\nAvoid: ${negativePrompt}` : prompt];
  }
  return [prompt, negativePrompt].filter((value) => value.trim().length > 0);
}

export function extractRequestedPrompt(request: unknown): string {
  if (!request || typeof request !== "object") return "";
  const fields = request as Record<string, unknown>;
  const payload =
    fields.payload && typeof fields.payload === "object"
      ? (fields.payload as Record<string, unknown>)
      : fields;
  return typeof payload.prompt === "string" ? payload.prompt : "";
}

export function classifyNudityRequest(text: string): "nudity" | null {
  const override = getSecurityPolicyOverrides().contentModeration?.classifyNudityRequest;
  return override ? override(text) : null;
}

export function classifyGenerationPromptBlock(
  request: unknown,
  semanticReview = false,
): GenerationPromptBlockCategory | null {
  const override = getSecurityPolicyOverrides().contentModeration?.classifyPromptBlock;
  return override ? override(request, semanticReview) : null;
}

export function isGenerationPromptBlocked(request: unknown): boolean {
  return classifyGenerationPromptBlock(request) !== null;
}
