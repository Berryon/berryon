import {
  contentPolicyVerdict,
  GENERATION_IMAGE_POLICY,
  GENERATION_REQUEST_POLICY,
} from "@repo/generation-core";
import { APICallError, JSONParseError, TypeValidationError } from "ai";
import { z } from "zod";
import { env } from "../env";
import { createMastraModel, getDeepSeekOptions } from "./agent-model/mastra-model";
import { providerKeysBlocked } from "./desktop-cloud-session";
import type { PromptModerationOutcome } from "./generation-prompt-moderation";
import { getSecurityPolicyOverrides } from "./security-policy-registry";

const classificationSchema = z
  .object({
    categories: z
      .object({ nudity: z.boolean(), sexual: z.boolean(), "sexual/minors": z.boolean() })
      .strict(),
    category_scores: z
      .object({
        nudity: z.number().min(0).max(1),
        sexual: z.number().min(0).max(1),
        "sexual/minors": z.number().min(0).max(1),
      })
      .strict(),
  })
  .strict();

const chatCompletionSchema = z.object({
  choices: z
    .array(
      z.object({
        finish_reason: z.literal("stop"),
        message: z.object({ content: z.string().trim().min(1), refusal: z.null().optional() }),
      }),
    )
    .min(1),
});

// The SDK's unified stop reason alone does not reject incomplete Responses messages or refusals.
const responsesCompletionSchema = z.object({
  status: z.literal("completed"),
  output: z.array(
    z.union([
      z.object({ type: z.literal("reasoning") }),
      z.object({
        type: z.literal("message"),
        status: z.literal("completed"),
        refusal: z.null().optional(),
        content: z
          .array(
            z.object({
              type: z.literal("output_text"),
              text: z.string(),
              refusal: z.null().optional(),
            }),
          )
          .min(1),
      }),
    ]),
  ),
});

// The provider endpoint's fixed "sexual" category clears artistic, implied and silhouette nudity;
// this reviewer applies Berryon's own written policy (shared with the generated-image reviewer).
export const GENERATION_CONTENT_POLICY = GENERATION_REQUEST_POLICY;

export type DeepSeekPromptModerationOutcome =
  | Extract<PromptModerationOutcome, { kind: "unavailable" }>
  | (Exclude<PromptModerationOutcome, { kind: "unavailable" }> & {
      // Model-generated diagnostics, not calibrated probabilities or decision thresholds.
      scores: z.infer<typeof classificationSchema>["category_scores"];
    });

export function isDeepSeekModerationConfigured(): boolean {
  return Boolean(providerKeysBlocked() ? undefined : env.DEEPSEEK_API_KEY);
}

export async function moderatePromptWithDeepSeek(
  text: string,
): Promise<DeepSeekPromptModerationOutcome> {
  const systemPrompt =
    getSecurityPolicyOverrides().contentModeration?.getRequestPolicyPrompt?.() ??
    GENERATION_CONTENT_POLICY;
  return await classifyWithDeepSeek(
    systemPrompt,
    [{ type: "text", text }],
    5000,
    "generation_prompt_moderation",
  );
}

/**
 * A generated image (768px JPEG, not yet stored) against the same written policy. Measured at about
 * 1-3s; a full-size image is several times slower, so callers pass the moderation-sized copy.
 */
export async function moderateImageWithDeepSeek(
  jpeg: Uint8Array,
): Promise<DeepSeekPromptModerationOutcome> {
  const systemPrompt =
    getSecurityPolicyOverrides().contentModeration?.getImagePolicyPrompt?.() ??
    GENERATION_IMAGE_POLICY;
  return await classifyWithDeepSeek(
    systemPrompt,
    [
      { type: "text", text: "Review this generated image." },
      { type: "file", mediaType: "image/jpeg", data: { type: "data", data: jpeg } },
    ],
    10_000,
    "generation_output_moderation",
  );
}

type ReviewContent =
  | { type: "text"; text: string }
  | { type: "file"; mediaType: "image/jpeg"; data: { type: "data"; data: Uint8Array } };

async function classifyWithDeepSeek(
  system: string,
  userContent: ReviewContent[],
  timeoutMs: number,
  tag: string,
): Promise<DeepSeekPromptModerationOutcome> {
  if (!isDeepSeekModerationConfigured()) return { kind: "unavailable", reason: "not_configured" };

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const { identity, model } = createMastraModel("deepseek-v4-flash-vision", env);
    const response = await model.doGenerate({
      prompt: [
        { role: "system", content: system },
        { role: "user", content: userContent },
      ],
      responseFormat: { type: "json" },
      maxOutputTokens: 256,
      providerOptions: getDeepSeekOptions(tag, identity.protocol),
      abortSignal: controller.signal,
    });
    const completionSchema =
      identity.protocol === "openai-responses" ? responsesCompletionSchema : chatCompletionSchema;
    if (
      response.finishReason.unified !== "stop" ||
      !completionSchema.safeParse(response.response?.body).success
    ) {
      return { kind: "unavailable", reason: "invalid_response" };
    }
    const content = response.content
      .filter((part) => part.type === "text")
      .map((part) => part.text)
      .join("")
      .trim();
    if (!content) return { kind: "unavailable", reason: "invalid_response" };
    const classification = classificationSchema.safeParse(JSON.parse(content));
    if (!classification.success) return { kind: "unavailable", reason: "invalid_response" };

    const { categories, category_scores: scores } = classification.data;
    const verdict = contentPolicyVerdict(categories);
    return verdict ? { kind: "blocked", verdict, scores } : { kind: "clear", scores };
  } catch (error) {
    if (controller.signal.aborted) return { kind: "unavailable", reason: "AbortError" };
    if (APICallError.isInstance(error) && Number.isInteger(error.statusCode)) {
      const status = error.statusCode as number;
      return {
        kind: "unavailable",
        reason: status >= 400 && status <= 599 ? `http_${status}` : "invalid_response",
      };
    }
    if (
      error instanceof SyntaxError ||
      JSONParseError.isInstance(error) ||
      TypeValidationError.isInstance(error)
    ) {
      return { kind: "unavailable", reason: "invalid_response" };
    }
    // Do not expose provider text, prompts, exception messages, or arbitrary exception names.
    const reason = error instanceof TypeError ? "TypeError" : "request_failed";
    return { kind: "unavailable", reason };
  } finally {
    clearTimeout(timer);
  }
}
