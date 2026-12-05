import type { ProviderOutput } from "../../workflow/contracts";

// Output moderation gate: runs after the provider succeeded and BEFORE materialization, so blocked
// content is never downloaded, never written to R2 and never served. That ordering is the whole
// point of the gate: "withhold the image" then means nothing was ever stored.
//
// The verdict comes from the APIMart moderation endpoint. Verified live on 2026-09-19: image inputs
// NEVER carry the `sexual/minors` category (`category_applied_input_types` returns an empty list for
// it), so this gate can only see a generic sexual signal. That is why a hit fails the task, refunds
// the credits and alerts for human review, but never auto-bans an account: a generic score is not
// evidence of child sexual abuse material, and only a human should act on it. Prompt text, by
// contrast, does carry `sexual/minors` and does auto-ban in the API.

const DEFAULT_BASE_URL = "https://api.apimart.ai";
const DEFAULT_TIMEOUT_MS = 5000;

// Provider-agnostic: the runtime reports a task failure, not an HTTP response.
export const OUTPUT_BLOCKED_ERROR_CODE = "GENERATION_OUTPUT_BLOCKED";
export const OUTPUT_BLOCKED_ERROR_MESSAGE =
  "The generated result did not meet the content policy and was withheld. No credits were consumed.";

export type OutputModerationResult =
  | { kind: "clear" }
  | { kind: "blocked"; verdict: "sexual" }
  | { kind: "unavailable"; reason: string };

export interface OutputModerationPort {
  review(input: { outputs: readonly ProviderOutput[] }): Promise<OutputModerationResult>;
}

type ModerationResponse = {
  results?: {
    flagged?: boolean;
    categories?: Record<string, boolean>;
    category_scores?: Record<string, number>;
  }[];
};

export function isOutputModerationConfigured(env: { APIMART_API_KEY?: string }): boolean {
  return Boolean(env.APIMART_API_KEY);
}

/** URL-backed images only; videos and locally rendered text/design layers are not image inputs. */
export function selectModerationInputs(
  outputs: readonly ProviderOutput[],
): readonly (ProviderOutput & { sourceUrl: string })[] {
  return outputs.filter(
    (output): output is ProviderOutput & { sourceUrl: string } =>
      output.mediaType === "image" && typeof output.sourceUrl === "string",
  );
}

export function classifyOutputModeration(payload: ModerationResponse): OutputModerationResult {
  const results = payload.results ?? [];
  for (const result of results) {
    if (result.categories?.sexual === true) return { kind: "blocked", verdict: "sexual" };
  }
  return { kind: "clear" };
}

class HttpOutputModeration implements OutputModerationPort {
  constructor(
    private readonly apiKey: string,
    private readonly baseUrl: string,
  ) {}

  async review(input: { outputs: readonly ProviderOutput[] }): Promise<OutputModerationResult> {
    const images = selectModerationInputs(input.outputs);
    const results = await Promise.all(images.map((image) => this.reviewImage(image.sourceUrl)));
    return (
      results.find((result) => result.kind === "blocked") ??
      results.find((result) => result.kind === "unavailable") ?? { kind: "clear" }
    );
  }

  private async reviewImage(sourceUrl: string): Promise<OutputModerationResult> {
    // The endpoint accepts one image per request; any blocked image withholds the whole task.
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), DEFAULT_TIMEOUT_MS);
    try {
      const response = await fetch(`${this.baseUrl}/v1/moderations`, {
        method: "POST",
        headers: { Authorization: `Bearer ${this.apiKey}`, "Content-Type": "application/json" },
        body: JSON.stringify({
          model: "omni-moderation-latest",
          input: [{ type: "image_url", image_url: { url: sourceUrl } }],
          stream: false,
        }),
        signal: controller.signal,
      });
      if (!response.ok) {
        return { kind: "unavailable", reason: `http_${response.status}` };
      }
      return classifyOutputModeration((await response.json()) as ModerationResponse);
    } catch (error) {
      return { kind: "unavailable", reason: error instanceof Error ? error.name : "unknown" };
    } finally {
      clearTimeout(timer);
    }
  }
}

export class SkippedOutputModeration implements OutputModerationPort {
  async review(): Promise<OutputModerationResult> {
    return { kind: "unavailable", reason: "not_configured" };
  }
}

export function createOutputModerationPort(env: {
  APIMART_API_KEY?: string;
  APIMART_BASE_URL?: string;
}): OutputModerationPort {
  if (!env.APIMART_API_KEY) return new SkippedOutputModeration();
  return new HttpOutputModeration(env.APIMART_API_KEY, env.APIMART_BASE_URL || DEFAULT_BASE_URL);
}
