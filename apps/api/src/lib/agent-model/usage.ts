import type { AgentModelUsage } from "./types";

/** The step usage Mastra reports. `raw` is the model-level usage; its own `raw` is the provider JSON. */
export interface StepUsageSource {
  inputTokens?: number;
  outputTokens?: number;
  reasoningTokens?: number;
  cachedInputTokens?: number;
  cacheCreationInputTokens?: number;
  raw?: unknown;
}

type JsonRecord = Record<string, unknown>;

function record(value: unknown): JsonRecord | undefined {
  return typeof value === "object" && value !== null && !Array.isArray(value)
    ? (value as JsonRecord)
    : undefined;
}

function count(value: unknown): number | undefined {
  return typeof value === "number" && Number.isFinite(value) && value >= 0 ? value : undefined;
}

function firstCount(...values: unknown[]): number | undefined {
  for (const value of values) {
    const found = count(value);
    if (found !== undefined) return found;
  }
  return undefined;
}

function providerUsage(raw: unknown): JsonRecord | undefined {
  const usage = record(raw);
  if (!usage) return undefined;
  // V3 model usage nests tokens in objects and keeps the provider JSON under `raw`.
  return typeof usage.inputTokens === "object" ? record(usage.raw) : usage;
}

/**
 * Reads token counts for one model call. Provider fields win over the SDK's mapped counts because
 * DeepSeek reports cache hits as `prompt_cache_hit_tokens`, which the OpenAI provider does not map.
 */
export function readStepUsage(usage: StepUsageSource | undefined): AgentModelUsage | null {
  if (!usage) return null;
  const raw = providerUsage(usage.raw);
  const promptDetails = record(raw?.prompt_tokens_details);
  const inputDetails = record(raw?.input_tokens_details);
  const completionDetails = record(raw?.completion_tokens_details);
  const outputDetails = record(raw?.output_tokens_details);
  const serverTools = record(raw?.server_tool_use);

  const cacheRead = firstCount(
    raw?.prompt_cache_hit_tokens,
    promptDetails?.cached_tokens,
    inputDetails?.cached_tokens,
    usage.cachedInputTokens,
  );
  const cacheWrite = firstCount(usage.cacheCreationInputTokens);
  const cacheMiss =
    firstCount(raw?.prompt_cache_miss_tokens) ??
    (cacheRead !== undefined && usage.inputTokens !== undefined
      ? Math.max(0, usage.inputTokens - cacheRead - (cacheWrite ?? 0))
      : undefined);
  const toolSearch = firstCount(serverTools?.tool_search);
  const toolFetch = firstCount(serverTools?.tool_fetch);

  return {
    inputTokens: usage.inputTokens,
    outputTokens: usage.outputTokens,
    cacheReadInputTokens: cacheRead,
    cacheWriteInputTokens: cacheWrite,
    cacheMissInputTokens: cacheMiss,
    reasoningTokens: firstCount(
      usage.reasoningTokens,
      completionDetails?.reasoning_tokens,
      outputDetails?.reasoning_tokens,
    ),
    ...(toolSearch !== undefined || toolFetch !== undefined
      ? {
          serverToolUse: {
            ...(toolSearch !== undefined ? { toolSearch } : {}),
            ...(toolFetch !== undefined ? { toolFetch } : {}),
          },
        }
      : {}),
  };
}

/** The usage `generateText` returns, as far as billing needs it. */
export interface GenerateTextUsageSource {
  inputTokens?: number;
  outputTokens?: number;
  inputTokenDetails?: { cacheReadTokens?: number; cacheWriteTokens?: number };
  outputTokenDetails?: { reasoningTokens?: number };
  raw?: unknown;
}

/** Reads token counts from a `generateText` result's `usage`; `raw` holds the provider JSON. */
export function readGenerateTextUsage(
  usage: GenerateTextUsageSource | undefined,
): AgentModelUsage | null {
  if (!usage) return null;
  return readStepUsage({
    inputTokens: usage.inputTokens,
    outputTokens: usage.outputTokens,
    reasoningTokens: usage.outputTokenDetails?.reasoningTokens,
    cachedInputTokens: usage.inputTokenDetails?.cacheReadTokens,
    cacheCreationInputTokens: usage.inputTokenDetails?.cacheWriteTokens,
    raw: usage.raw,
  });
}

/**
 * The OpenAI provider's response schemas drop unknown usage keys, so a DeepSeek chat or
 * responses payload would lose `prompt_cache_hit_tokens` before the SDK maps cache reads.
 * Copy it into the field the SDK already understands (`cached_tokens`) when that is absent.
 */
function exposeCacheHitTokens(payload: unknown): boolean {
  const body = record(payload);
  const usage = record(body?.usage) ?? record(record(body?.response)?.usage);
  const hit = count(usage?.prompt_cache_hit_tokens);
  if (!usage || hit === undefined) return false;
  let changed = false;
  for (const [totalKey, detailsKey] of [
    ["prompt_tokens", "prompt_tokens_details"],
    ["input_tokens", "input_tokens_details"],
  ] as const) {
    if (!(totalKey in usage)) continue;
    const details = record(usage[detailsKey]) ?? {};
    if (count(details.cached_tokens) !== undefined && details.cached_tokens !== 0) continue;
    usage[detailsKey] = { ...details, cached_tokens: hit };
    changed = true;
  }
  return changed;
}

/** Rewrites JSON and SSE bodies so that cache hits survive schema parsing; other responses pass through. */
export async function withCacheHitUsage(response: Response): Promise<Response> {
  if (!response.ok || !response.body) return response;
  const contentType = response.headers.get("content-type") ?? "";
  const headers = new Headers(response.headers);
  headers.delete("content-length");
  const init = { status: response.status, statusText: response.statusText, headers };

  if (contentType.includes("text/event-stream")) {
    return new Response(response.body.pipeThrough(cacheHitSseTransform()), init);
  }
  if (!contentType.includes("application/json")) return response;
  const text = await response.text();
  if (!text.includes("prompt_cache_hit_tokens")) return new Response(text, init);
  try {
    const payload: unknown = JSON.parse(text);
    return new Response(exposeCacheHitTokens(payload) ? JSON.stringify(payload) : text, init);
  } catch {
    return new Response(text, init);
  }
}

function cacheHitSseTransform(): TransformStream<Uint8Array, Uint8Array> {
  const decoder = new TextDecoder();
  const encoder = new TextEncoder();
  let pending = "";
  const rewrite = (line: string) => {
    if (!line.startsWith("data:") || !line.includes("prompt_cache_hit_tokens")) return line;
    try {
      const payload: unknown = JSON.parse(line.slice(5));
      return exposeCacheHitTokens(payload) ? `data: ${JSON.stringify(payload)}` : line;
    } catch {
      return line;
    }
  };
  return new TransformStream({
    transform(chunk, controller) {
      pending += decoder.decode(chunk, { stream: true });
      const lines = pending.split("\n");
      pending = lines.pop() ?? "";
      if (lines.length) controller.enqueue(encoder.encode(`${lines.map(rewrite).join("\n")}\n`));
    },
    flush(controller) {
      pending += decoder.decode();
      if (pending) controller.enqueue(encoder.encode(rewrite(pending)));
    },
  });
}
