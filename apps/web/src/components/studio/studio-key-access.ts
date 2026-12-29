import type { ByokSettingsResponse } from "@repo/shared";
import { useQuery } from "@tanstack/react-query";
import { useMemo } from "react";
import { byokSettingsQuery } from "@/hooks/use-api-key-status";
import { getApiKeyReadiness, isProviderReady } from "@/lib/api-keys";
import { useOwnKeys } from "@/lib/billing-mode";
import type { StudioLocale } from "./studio-models";

export interface StudioKeyAccess {
  chat: boolean;
  media: boolean;
  requiredKeys: ReadonlyMap<string, string>;
  lockedModels: ReadonlyMap<string, string>;
}

const PROVIDER_NAMES = { apimart: "APIMart", fal: "fal" } as const;

export function resolveStudioKeyAccess({
  providers,
  mediaModelProviders,
}: Pick<ByokSettingsResponse, "providers" | "mediaModelProviders">): StudioKeyAccess {
  const readiness = getApiKeyReadiness(providers);
  const ready = new Set<string>(providers.filter(isProviderReady).map(({ provider }) => provider));
  const requiredKeys = new Map(
    Object.entries(mediaModelProviders)
      .filter(([, capable]) => capable.length > 0 && !capable.some((key) => ready.has(key)))
      .map(([id, capable]) => [id, capable.map((key) => PROVIDER_NAMES[key]).join(" / ")]),
  );
  return {
    ...readiness,
    requiredKeys,
    lockedModels: readiness.media ? requiredKeys : new Map(),
  };
}

export function resolveStudioKeyNotice(
  access: StudioKeyAccess | null,
  modelId: string,
  locale: StudioLocale,
): string | null {
  const keys = access?.requiredKeys.get(modelId);
  if (!keys) return null;
  return locale === "zh-CN" ? `这个模型需要 ${keys} 密钥` : `This model needs an API key: ${keys}`;
}

export function useStudioKeyAccess(enabled: boolean): StudioKeyAccess | null {
  const ownKeys = useOwnKeys();
  const { data } = useQuery({ ...byokSettingsQuery, enabled: enabled && ownKeys });
  return useMemo(() => (data && ownKeys ? resolveStudioKeyAccess(data) : null), [data, ownKeys]);
}
