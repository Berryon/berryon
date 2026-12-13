import { AsyncLocalStorage } from "node:async_hooks";
import type { FalClient } from "@fal-ai/client";
import * as falClientModule from "@fal-ai/client";
import { env } from "../env";
import { isSelfHostMode } from "./self-host-mode";

export interface MediaByokContext {
  apimartApiKey?: string;
  apimartBaseUrl?: string;
  falApiKey?: string;
}

const mediaByokStorage = new AsyncLocalStorage<MediaByokContext | undefined>();
const MAX_BYOK_FAL_CLIENTS = 64;
const byokFalClients = new Map<string, FalClient>();
let configuredServerFalKey: string | undefined;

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
  if (!isSelfHostMode()) {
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
  const byok = getActiveMediaByok();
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
  const byokKey = getActiveMediaByok()?.falApiKey?.trim();
  if (byokKey) {
    let client = byokFalClients.get(byokKey);
    if (!client) {
      if (byokFalClients.size >= MAX_BYOK_FAL_CLIENTS) {
        const oldestKey = byokFalClients.keys().next().value;
        if (oldestKey) byokFalClients.delete(oldestKey);
      }
      client = falClientModule.createFalClient({ credentials: byokKey });
      byokFalClients.set(byokKey, client);
    }
    return client;
  }

  const key = getActiveFalApiKey();
  if (!key) {
    throw new Error("fal.ai not configured. Please set FAL_KEY environment variable.");
  }
  if (configuredServerFalKey !== key && typeof falClientModule.fal.config === "function") {
    falClientModule.fal.config({ credentials: key });
    configuredServerFalKey = key;
  }
  return falClientModule.fal;
}
