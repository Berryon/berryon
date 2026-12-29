import {
  activePromoSignature,
  getActivePricingTariffs,
  getPricingTariffStoreVersion,
  type PricingTariffSnapshot,
  pricingTariffSnapshotSchema,
  type QuoteRuntimeOptions,
  setActivePricingTariffs,
  subscribePricingTariffs,
} from "@repo/shared";
import { useEffect, useSyncExternalStore } from "react";
import { env } from "../env";
import { isBillingEnabled, useBillingEnabled } from "./billing-mode";
import { isDesktopCloud, selectDesktopCloud, useDesktopAccountStore } from "./desktop-account";

export const WEB_PRICING_TARIFFS_TTL_MS = 60_000;

let nextRefreshAfterMs = 0;
let inFlightFetch: Promise<PricingTariffSnapshot | null> | null = null;
const promoListeners = new Set<() => void>();
let promoVersion = 0;
let sourceVersion = 0;
let runtime: (QuoteRuntimeOptions & { version: number }) | undefined;

useDesktopAccountStore.subscribe((state, previous) => {
  if (selectDesktopCloud(state) === selectDesktopCloud(previous)) return;
  sourceVersion++;
  nextRefreshAfterMs = 0;
  inFlightFetch = null;
  if (!isBillingEnabled()) setActivePricingTariffs(null);
  for (const listener of promoListeners) listener();
});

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
  if (typeof window === "undefined" || !isBillingEnabled()) return null;
  const nowMs = options?.nowMs ?? Date.now();
  if (!options?.force) {
    if (inFlightFetch) return inFlightFetch;
    if (nowMs < nextRefreshAfterMs) return getActivePricingTariffs();
  }
  const fetchFn = options?.fetchImpl ?? fetch;
  const endpoint = `${env.VITE_API_URL}/api/pricing-tariffs?catalog=1`;
  async function load(): Promise<PricingTariffSnapshot | null> {
    const response = await fetchFn(endpoint, {
      cache: "no-store",
      signal: AbortSignal.timeout(10_000),
    });
    if (!response.ok) return getActivePricingTariffs();
    const payload = (await response.json()) as {
      success?: boolean;
      data?: { tariffs?: unknown };
    };
    if (inFlightFetch !== request || !payload?.success || payload.data?.tariffs === undefined) {
      return getActivePricingTariffs();
    }
    const parsed =
      payload.data.tariffs === null
        ? null
        : pricingTariffSnapshotSchema.parse(payload.data.tariffs);
    setActivePricingTariffs(parsed);
    if (parsed || !isDesktopCloud()) nextRefreshAfterMs = nowMs + WEB_PRICING_TARIFFS_TTL_MS;
    return parsed;
  }
  const request = load().catch(() => getActivePricingTariffs());
  inFlightFetch = request;
  try {
    return await request;
  } finally {
    if (inFlightFetch === request) inFlightFetch = null;
  }
}

function subscribe(listener: () => void) {
  const unsubscribe = subscribePricingTariffs(listener);
  promoListeners.add(listener);
  return () => {
    unsubscribe();
    promoListeners.delete(listener);
  };
}

function currentRuntime() {
  const version = getPricingTariffStoreVersion() + promoVersion + sourceVersion;
  if (runtime?.version !== version) {
    runtime = { version, tariffs: getActivePricingTariffs(), nowMs: Date.now() };
  }
  return runtime;
}

export function useQuoteRuntime() {
  return useSyncExternalStore(subscribe, currentRuntime, currentRuntime);
}

export function usePricingTariffVersion(): number {
  return useQuoteRuntime().version;
}

export function usePricingTariffsBootstrap(): void {
  const enabled = useBillingEnabled();
  useEffect(() => {
    if (!enabled) return;
    let pollTimer: ReturnType<typeof setTimeout>;
    let promoTimer: ReturnType<typeof setTimeout>;
    let stopped = false;

    function schedulePromos() {
      clearTimeout(promoTimer);
      const tariffs = getActivePricingTariffs();
      if (!tariffs) return;
      const now = Date.now();
      if (
        activePromoSignature(tariffs, now) !== activePromoSignature(tariffs, currentRuntime().nowMs)
      ) {
        promoVersion++;
        for (const listener of promoListeners) listener();
      }
      let next = Number.POSITIVE_INFINITY;
      for (const { promo } of Object.values(tariffs.profiles)) {
        if (!promo) continue;
        for (const date of [promo.startsAt, promo.endsAt]) {
          if (!date) continue;
          const boundary = Date.parse(date);
          if (boundary > now) next = Math.min(next, boundary);
        }
      }
      if (Number.isFinite(next)) {
        promoTimer = setTimeout(schedulePromos, Math.min(next - now, 2_147_483_647));
      }
    }

    async function poll() {
      clearTimeout(pollTimer);
      if (document.visibilityState !== "visible") return;
      await refreshWebPricingTariffs();
      if (stopped || document.visibilityState !== "visible") return;
      clearTimeout(pollTimer);
      pollTimer = setTimeout(poll, Math.max(5_000, nextRefreshAfterMs - Date.now()));
    }

    function onVisibilityChange() {
      schedulePromos();
      void poll();
    }
    const unsubscribe = subscribePricingTariffs(schedulePromos);
    document.addEventListener("visibilitychange", onVisibilityChange);
    onVisibilityChange();
    return () => {
      stopped = true;
      clearTimeout(pollTimer);
      clearTimeout(promoTimer);
      unsubscribe();
      document.removeEventListener("visibilitychange", onVisibilityChange);
    };
  }, [enabled]);
}
