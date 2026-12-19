import {
  getActivePricingTariffs,
  getPricingTariffStoreVersion,
  type PricingTariffSnapshot,
  pricingTariffSnapshotSchema,
  setActivePricingTariffs,
  subscribePricingTariffs,
} from "@repo/shared";
import { useEffect, useSyncExternalStore } from "react";
import { env } from "../env";

export const WEB_PRICING_TARIFFS_TTL_MS = 60_000;

let nextRefreshAfterMs = 0;
let inFlightFetch: Promise<PricingTariffSnapshot | null> | null = null;

export function resetWebPricingTariffsClientForTests(): void {
  nextRefreshAfterMs = 0;
  inFlightFetch = null;
  setActivePricingTariffs(null);
}

export async function refreshWebPricingTariffs(options?: {
  force?: boolean;
  nowMs?: number;
  fetchImpl?: typeof fetch;
}): Promise<PricingTariffSnapshot | null> {
  if (typeof window === "undefined" || env.VITE_SELF_HOST_MODE) {
    return null;
  }
  const nowMs = options?.nowMs ?? Date.now();
  if (!options?.force && nowMs < nextRefreshAfterMs) {
    return getActivePricingTariffs();
  }
  if (inFlightFetch) {
    return inFlightFetch;
  }
  const fetchFn = options?.fetchImpl ?? fetch;
  const endpoint = `${env.VITE_API_URL}/api/pricing-tariffs`;
  let requestPromise: Promise<PricingTariffSnapshot | null> | null = null;
  requestPromise = (async () => {
    try {
      const response = await fetchFn(endpoint, { method: "GET" });
      if (!response.ok) {
        return getActivePricingTariffs();
      }
      const payload = (await response.json()) as {
        success?: boolean;
        data?: { tariffs?: unknown };
      };
      if (!payload?.success || !payload.data) {
        return getActivePricingTariffs();
      }
      if (payload.data.tariffs === null || payload.data.tariffs === undefined) {
        setActivePricingTariffs(null);
        nextRefreshAfterMs = nowMs + WEB_PRICING_TARIFFS_TTL_MS;
        return null;
      }
      const parsed = pricingTariffSnapshotSchema.parse(payload.data.tariffs);
      setActivePricingTariffs(parsed);
      nextRefreshAfterMs = nowMs + WEB_PRICING_TARIFFS_TTL_MS;
      return parsed;
    } catch {
      return getActivePricingTariffs();
    } finally {
      if (inFlightFetch === requestPromise) {
        inFlightFetch = null;
      }
    }
  })();
  inFlightFetch = requestPromise;
  return requestPromise;
}

export function usePricingTariffVersion(): number {
  return useSyncExternalStore(
    subscribePricingTariffs,
    getPricingTariffStoreVersion,
    getPricingTariffStoreVersion,
  );
}

export function usePricingTariffsBootstrap(): void {
  useEffect(() => {
    if (env.VITE_SELF_HOST_MODE) return;
    void refreshWebPricingTariffs();
    const handleVisibilityChange = () => {
      if (document.visibilityState === "visible") {
        void refreshWebPricingTariffs();
      }
    };
    document.addEventListener("visibilitychange", handleVisibilityChange);
    return () => {
      document.removeEventListener("visibilitychange", handleVisibilityChange);
    };
  }, []);
}
