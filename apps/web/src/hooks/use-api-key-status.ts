import type { ByokSettingsResponse } from "@repo/shared";
import { useQuery } from "@tanstack/react-query";
import { quietApi, unwrap } from "@/lib/api";
import { getApiKeyReadiness } from "@/lib/api-keys";

export const byokSettingsQuery = {
  queryKey: ["byok", "settings"] as const,
  queryFn: (): Promise<ByokSettingsResponse> => unwrap(quietApi.api.byok.$get()),
};

export function useApiKeyStatus(enabled: boolean) {
  const { data } = useQuery({ ...byokSettingsQuery, enabled });
  return enabled && data ? getApiKeyReadiness(data.providers) : null;
}
