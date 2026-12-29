import {
  BYOK_PROVIDER_IDS,
  type ByokProviderId,
  type ByokProviderStatus,
  type ByokSettingsResponse,
  type UpdateByokSettingsInput,
  validateSafeByokUrl,
} from "@repo/shared";
import { and, eq, sql } from "drizzle-orm";
import { userByokKeys } from "../db/schema-byok";
import { env } from "../env";
import { desktopRoute, isAiSourceUnchosen, isDesktopCloud } from "./desktop-cloud-session";

async function loadDb() {
  const { db } = await import("../db");
  return db;
}

import type { FlowLlmCredentials } from "../routes/agent/flow-ai-llm";
import { decryptApiKey, encryptApiKey, maskApiKey } from "./byok-crypto";
import { isDesktopMode, isLocalByokUrlsAllowed } from "./desktop-security";
import { getStorageMode } from "./r2";
import { isSelfHostMode } from "./self-host-mode";

export interface UserByokCredentials extends FlowLlmCredentials {
  apimartApiKey?: string;
  apimartBaseUrl?: string;
  falApiKey?: string;
}

export class ByokLookupError extends Error {}

type ProviderFieldPatch = {
  apiKey?: string;
  baseUrl?: string;
  model?: string;
};

function isByokEnabled(): boolean {
  return (
    isSelfHostMode() &&
    Boolean(
      process.env.BYOK_ENCRYPTION_KEY?.trim() ||
        process.env.BETTER_AUTH_SECRET?.trim() ||
        env.BETTER_AUTH_SECRET,
    )
  );
}

function isServerConfigured(provider: ByokProviderId): boolean {
  switch (provider) {
    case "apimart":
      return Boolean(process.env.APIMART_API_KEY?.trim());
    case "fal":
      return Boolean(process.env.FAL_KEY?.trim());
    case "anthropic":
      return Boolean(process.env.ANTHROPIC_API_KEY?.trim());
    case "deepseek":
      return Boolean(process.env.DEEPSEEK_API_KEY?.trim());
    case "openai":
      return Boolean(process.env.OPENAI_API_KEY?.trim());
  }
}

function extractProviderPatches(
  input: UpdateByokSettingsInput,
): Partial<Record<ByokProviderId, ProviderFieldPatch>> {
  const patches: Partial<Record<ByokProviderId, ProviderFieldPatch>> = {};

  const assign = (provider: ByokProviderId, patch: ProviderFieldPatch) => {
    if (patch.apiKey !== undefined || patch.baseUrl !== undefined || patch.model !== undefined) {
      patches[provider] = patch;
    }
  };

  assign("apimart", { apiKey: input.apimartApiKey, baseUrl: input.apimartBaseUrl });
  assign("fal", { apiKey: input.falApiKey });
  assign("anthropic", {
    apiKey: input.anthropicApiKey,
    baseUrl: input.anthropicBaseUrl,
    model: input.anthropicModel,
  });
  assign("deepseek", {
    apiKey: input.deepseekApiKey,
    baseUrl: input.deepseekBaseUrl,
    model: input.deepseekModel,
  });
  assign("openai", {
    apiKey: input.openaiApiKey,
    baseUrl: input.openaiBaseUrl,
    model: input.openaiModel,
  });

  return patches;
}

function buildByokAad(userId: string, provider: ByokProviderId): string {
  return `${userId}:${provider}`;
}

/** Loads decrypted BYOK overrides for a user; never logs plaintext secrets. */
export async function getByokOverridesForUser(
  userId: string,
  legacySubmission?: { provider: string; startedAt: Date },
): Promise<UserByokCredentials | undefined> {
  // Cloud mode never allows user-supplied API keys and must never query user_byok_keys.
  if (isDesktopCloud() || isAiSourceUnchosen() || !isSelfHostMode()) {
    return undefined;
  }

  let rows: (typeof userByokKeys.$inferSelect)[];
  try {
    const db = await loadDb();
    rows = await db.select().from(userByokKeys).where(eq(userByokKeys.userId, userId));
  } catch {
    throw new ByokLookupError("Could not load personal API keys. Please retry.");
  }

  if (legacySubmission) {
    const original = rows.find((row) => row.provider === legacySubmission.provider);
    if (!original?.encryptedKey || original.updatedAt >= legacySubmission.startedAt)
      throw new Error("Cannot verify the original personal API key.");
  }
  if (rows.length === 0 && !isDesktopMode()) return undefined;

  const credentials: UserByokCredentials = {};
  let hasAnyOverride = false;

  const allowLocalByok = isLocalByokUrlsAllowed();
  const urlOptions = { allowHttp: allowLocalByok, allowLoopback: allowLocalByok };

  for (const row of rows) {
    let baseUrl: string | undefined;
    if (row.baseUrl) {
      const check = validateSafeByokUrl(row.baseUrl, urlOptions);
      if (!check.valid) {
        credentials.blockedProviders ??= {};
        credentials.blockedProviders[row.provider] =
          `Personal ${row.provider} base URL is blocked by current security settings. Re-enable local model endpoints or update it in Settings.`;
        hasAnyOverride = true;
        continue;
      }
      baseUrl = check.url;
    }
    let apiKey: string | undefined;
    if (row.encryptedKey) {
      try {
        apiKey = decryptApiKey(row.encryptedKey, { aad: buildByokAad(userId, row.provider) });
      } catch {
        credentials.blockedProviders ??= {};
        credentials.blockedProviders[row.provider] =
          `Could not decrypt the personal ${row.provider} API key. Re-save it in Settings.`;
        hasAnyOverride = true;
        continue;
      }
    }
    const model = row.model || undefined;

    switch (row.provider) {
      case "deepseek":
        if (apiKey) credentials.deepseekApiKey = apiKey;
        if (baseUrl) credentials.deepseekBaseUrl = baseUrl;
        if (model) credentials.deepseekModel = model;
        break;
      case "anthropic":
        if (apiKey) credentials.anthropicApiKey = apiKey;
        if (baseUrl) credentials.anthropicBaseUrl = baseUrl;
        if (model) credentials.anthropicModel = model;
        break;
      case "openai":
        if (apiKey) credentials.openaiApiKey = apiKey;
        if (baseUrl) credentials.openaiBaseUrl = baseUrl;
        if (model) credentials.openaiModel = model;
        break;
      case "apimart":
        if (apiKey) credentials.apimartApiKey = apiKey;
        if (baseUrl) credentials.apimartBaseUrl = baseUrl;
        break;
      case "fal":
        if (apiKey) credentials.falApiKey = apiKey;
        break;
    }

    if (apiKey || baseUrl || model) {
      hasAnyOverride = true;
    }
  }

  if (isDesktopMode())
    desktopRoute().mediaProviders = {
      fal:
        !credentials.blockedProviders?.fal &&
        Boolean(credentials.falApiKey || isServerConfigured("fal")),
      apimart:
        !credentials.blockedProviders?.apimart &&
        Boolean(credentials.apimartApiKey || isServerConfigured("apimart")),
    };
  return hasAnyOverride ? credentials : undefined;
}

/** Returns masked BYOK configuration status for all supported providers. */
export async function getByokSettingsForUser(userId: string): Promise<ByokSettingsResponse> {
  const db = await loadDb();
  const cloud = isDesktopCloud();
  const rows = cloud
    ? await db
        .select({
          provider: userByokKeys.provider,
          baseUrl: userByokKeys.baseUrl,
          model: userByokKeys.model,
          keyHint: userByokKeys.keyHint,
          hasKey: sql<boolean>`${userByokKeys.encryptedKey} IS NOT NULL`,
        })
        .from(userByokKeys)
        .where(eq(userByokKeys.userId, userId))
    : await db.select().from(userByokKeys).where(eq(userByokKeys.userId, userId));

  const byProvider = new Map(rows.map((row) => [row.provider, row]));
  const selfHost = isSelfHostMode();
  const allowLocal = isLocalByokUrlsAllowed();

  const providers: ByokProviderStatus[] = BYOK_PROVIDER_IDS.map((provider) => {
    const row = byProvider.get(provider);
    let decryptFailed = false;
    if (row && "encryptedKey" in row && row.encryptedKey) {
      try {
        decryptApiKey(row.encryptedKey, { aad: buildByokAad(userId, provider) });
      } catch {
        decryptFailed = true;
      }
    }
    const isKeylessLocalOpenAi =
      provider === "openai" &&
      allowLocal &&
      Boolean(row?.baseUrl) &&
      validateSafeByokUrl(row!.baseUrl!, { allowHttp: true, allowLoopback: true }).valid;
    return {
      provider,
      configuredByUser: Boolean(
        (row && ("hasKey" in row ? row.hasKey : row.encryptedKey)) || isKeylessLocalOpenAi,
      ),
      configuredByServer: selfHost && !cloud ? isServerConfigured(provider) : false,
      keyPreview: row?.keyHint ?? null,
      baseUrl: row?.baseUrl ?? null,
      model: row?.model ?? null,
      ...(decryptFailed ? { decryptFailed: true } : {}),
    };
  });

  const { getMediaModelProviders } = await import("./image-provider-routing");
  return {
    mediaModelProviders: getMediaModelProviders(),
    selfHostMode: selfHost,
    byokEnabled: isByokEnabled(),
    storageMode: selfHost ? getStorageMode() : "unconfigured",
    providers,
  };
}

/** Upserts or clears BYOK settings for a user and returns updated masked status. */
export async function updateByokSettingsForUser(
  userId: string,
  input: UpdateByokSettingsInput,
): Promise<ByokSettingsResponse> {
  const patches = extractProviderPatches(input);
  const entries = Object.entries(patches) as Array<[ByokProviderId, ProviderFieldPatch]>;

  if (entries.length > 0) {
    const db = await loadDb();
    const existingRows = await db
      .select()
      .from(userByokKeys)
      .where(eq(userByokKeys.userId, userId));
    const existingByProvider = new Map(existingRows.map((row) => [row.provider, row]));

    for (const [provider, patch] of entries) {
      const existing = existingByProvider.get(provider);

      let nextEncryptedKey = existing?.encryptedKey ?? null;
      let nextKeyHint = existing?.keyHint ?? null;
      if (patch.apiKey !== undefined) {
        if (patch.apiKey === "") {
          nextEncryptedKey = null;
          nextKeyHint = null;
        } else {
          nextEncryptedKey = encryptApiKey(patch.apiKey, { aad: buildByokAad(userId, provider) });
          nextKeyHint = maskApiKey(patch.apiKey);
        }
      }

      let nextBaseUrl = existing?.baseUrl ?? null;
      if (patch.baseUrl !== undefined) {
        nextBaseUrl = patch.baseUrl === "" ? null : patch.baseUrl;
      }

      let nextModel = existing?.model ?? null;
      if (patch.model !== undefined) {
        nextModel = patch.model === "" ? null : patch.model;
      }

      if (!nextEncryptedKey && !nextBaseUrl && !nextModel) {
        if (existing) {
          await db
            .delete(userByokKeys)
            .where(and(eq(userByokKeys.userId, userId), eq(userByokKeys.provider, provider)));
        }
        continue;
      }

      const now = new Date();
      await db
        .insert(userByokKeys)
        .values({
          userId,
          provider,
          encryptedKey: nextEncryptedKey,
          baseUrl: nextBaseUrl,
          model: nextModel,
          keyHint: nextKeyHint,
          createdAt: now,
          updatedAt: now,
        })
        .onConflictDoUpdate({
          target: [userByokKeys.userId, userByokKeys.provider],
          set: {
            encryptedKey: nextEncryptedKey,
            baseUrl: nextBaseUrl,
            model: nextModel,
            keyHint: nextKeyHint,
            updatedAt: now,
          },
        });
    }
  }

  return getByokSettingsForUser(userId);
}

/** Deletes a single provider's stored BYOK settings for the user. */
export async function deleteByokProviderForUser(
  userId: string,
  provider: ByokProviderId,
): Promise<ByokSettingsResponse> {
  const db = await loadDb();
  await db
    .delete(userByokKeys)
    .where(and(eq(userByokKeys.userId, userId), eq(userByokKeys.provider, provider)));

  return getByokSettingsForUser(userId);
}
