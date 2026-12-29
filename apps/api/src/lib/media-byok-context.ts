import { AsyncLocalStorage } from "node:async_hooks";
import { createHash } from "node:crypto";
import type { FalClient } from "@fal-ai/client";
import * as falClientModule from "@fal-ai/client";
import { parseFalSubmissionResponse } from "@repo/generation-core";
import { env } from "../env";
import { isDesktopCloud, providerKeysBlocked } from "./desktop-cloud-session";
import { isSelfHostMode } from "./self-host-mode";

export interface MediaByokContext {
  blockedProviders?: { apimart?: string; fal?: string };
  signal?: AbortSignal;
  onFalAccepted?: (requestId: string, endpoint: string) => Promise<unknown> | undefined;
  taskProvider?: "fal" | "apimart";
  apimartApiKey?: string;
  apimartBaseUrl?: string;
  falApiKey?: string;
}

const mediaByokStorage = new AsyncLocalStorage<MediaByokContext | undefined>();
const MAX_BYOK_FAL_CLIENTS = 64;
const byokFalClients = new Map<string, FalClient>();
let configuredServerFalKey: string | undefined;

const fetchFalRequest: typeof fetch = async (input, init) => {
  const url = new URL(input instanceof Request ? input.url : input);
  const ctx = getActiveMediaByok();
  if (ctx?.signal) {
    const signal = init?.signal;
    init = { ...init, signal: signal ? AbortSignal.any([signal, ctx.signal]) : ctx.signal };
  }
  const method = init?.method ?? (input instanceof Request ? input.method : "GET");
  if (
    ctx?.onFalAccepted &&
    method.toUpperCase() === "PUT" &&
    url.hostname === "queue.fal.run" &&
    url.pathname.endsWith("/cancel")
  ) {
    return new Response(null, { status: 204 });
  }
  if (method.toUpperCase() !== "POST" || url.hostname !== "queue.fal.run") {
    return fetch(input, init);
  }
  let response: Response;
  try {
    response = await fetch(input, { ...init, redirect: "error" });
    if (response.ok) {
      const receipt = await response.json();
      const { providerRequestId } = parseFalSubmissionResponse(receipt);
      if (ctx?.onFalAccepted) await ctx.onFalAccepted(providerRequestId, url.pathname.slice(1));
      return Response.json(receipt, { status: response.status });
    }
    if (response.status < 500) {
      const body = response.body ? await response.arrayBuffer() : null;
      return new Response(body, response);
    }
    await response.body?.cancel();
  } catch {
    throw new Error("fal.ai submission outcome unknown");
  }
  throw new Error(`fal.ai submission outcome unknown (HTTP ${response.status})`);
};

/**
 * Runs a media generation task with optional user-supplied BYOK credentials
 * scoped to the async call chain (Self-Host mode only).
 */
export function runWithUserMediaByok<T>(
  ctx: MediaByokContext | undefined,
  fn: () => Promise<T>,
): Promise<T> {
  return mediaByokStorage.run(ctx, fn);
}

export function getActiveMediaByok(): MediaByokContext | undefined {
  if (isDesktopCloud() || !isSelfHostMode()) {
    return undefined;
  }
  return mediaByokStorage.getStore();
}

/** A personal fal key takes priority over a server-only APIMart key for shared models. */
export function preferPersonalFal(): boolean {
  const byok = getActiveMediaByok();
  return Boolean(byok?.falApiKey?.trim() && !byok.apimartApiKey?.trim());
}

export function getActiveApimartCredentials(): { apiKey?: string; baseUrl: string } {
  if (providerKeysBlocked()) return { baseUrl: "" };
  const byok = getActiveMediaByok();
  if (byok?.blockedProviders?.apimart) return { baseUrl: "" };
  const byokKey = byok?.apimartApiKey?.trim();
  const defaultBaseUrl = "https://api.apimart.ai";
  if (byokKey) {
    return {
      apiKey: byokKey,
      baseUrl: byok?.apimartBaseUrl?.trim() || defaultBaseUrl,
    };
  }
  const envKey = env.APIMART_API_KEY?.trim() || process.env.APIMART_API_KEY?.trim() || undefined;
  return {
    apiKey: envKey,
    baseUrl: process.env.APIMART_BASE_URL?.trim() || env.APIMART_BASE_URL || defaultBaseUrl,
  };
}

export function getActiveFalApiKey(): string | undefined {
  if (providerKeysBlocked()) return undefined;
  if (getActiveMediaByok()?.blockedProviders?.fal) return undefined;
  const byokKey = getActiveMediaByok()?.falApiKey?.trim();
  if (byokKey) {
    return byokKey;
  }
  return env.FAL_KEY?.trim() || process.env.FAL_KEY?.trim() || undefined;
}

/**
 * Returns the fal.ai SDK client for the active async context: an isolated
 * client for per-user BYOK keys in Self-Host mode, or the shared singleton
 * configured with server `FAL_KEY`.
 */
export function getFalClient(): FalClient {
  if (isDesktopCloud()) throw new Error("CLOUD_FEATURE_UNAVAILABLE");
  const byokKey = getActiveMediaByok()?.falApiKey?.trim();
  if (byokKey) {
    let client = byokFalClients.get(byokKey);
    if (!client) {
      if (byokFalClients.size >= MAX_BYOK_FAL_CLIENTS) {
        const oldestKey = byokFalClients.keys().next().value;
        if (oldestKey) byokFalClients.delete(oldestKey);
      }
      client = falClientModule.createFalClient({ credentials: byokKey, fetch: fetchFalRequest });
      byokFalClients.set(byokKey, client);
    }
    return client;
  }

  const key = getActiveFalApiKey();
  if (!key) {
    throw new Error("fal.ai not configured. Please set FAL_KEY environment variable.");
  }
  if (configuredServerFalKey !== key && typeof falClientModule.fal.config === "function") {
    falClientModule.fal.config({ credentials: key, fetch: fetchFalRequest });
    configuredServerFalKey = key;
  }
  return falClientModule.fal;
}

export function credentialFingerprint(provider: string) {
  const byok = getActiveMediaByok();
  const fal = provider === "fal";
  const personal = Boolean((fal ? byok?.falApiKey : byok?.apimartApiKey)?.trim());
  const { apiKey, baseUrl } = fal
    ? { apiKey: getActiveFalApiKey(), baseUrl: "https://queue.fal.run" }
    : getActiveApimartCredentials();
  if (!apiKey) return undefined;
  return createHash("sha256")
    .update(JSON.stringify([provider, personal, baseUrl, apiKey]))
    .digest("hex");
}
