import { createHash } from "node:crypto";
import {
  activePromoSignature,
  BERRYON_USAGE_MARKUP_RATE,
  getActivePricingTariffs,
  IMAGE_MODEL_PRICING_MAP,
  PRICING_PROFILES,
  PRICING_TARIFFS_CURRENT_KEY,
  type PricingTariffSnapshot,
  pricingTariffSnapshotSchema,
  setActivePricingTariffs,
  VIDEO_MODEL_PRICING_MAP,
} from "@repo/shared";
import { appLogger } from "./logger";
import { isR2Configured, type R2ConditionalJsonResult, readR2JsonConditional } from "./r2";
import { isSelfHostMode } from "./self-host-mode";

export const PRICING_TARIFFS_TTL_MS = 30_000;
export const PRICING_TARIFFS_ERROR_BACKOFF_MS = 5_000;
const PRICING_TARIFFS_MAX_BYTES = 256 * 1024;
const PRICING_TARIFFS_TIMEOUT_MS = 5_000;

export type PricingTariffsConditionalReader = (input: {
  key: string;
  ifNoneMatch?: string;
  maxBytes: number;
  timeoutMs: number;
}) => Promise<R2ConditionalJsonResult>;

let cachedEtag: string | undefined;
let expiresAtMs = 0;
let inFlightRefresh: Promise<PricingTariffSnapshot | null> | null = null;
let customReader: PricingTariffsConditionalReader | null = null;
let pricingVersionKey: string | undefined;
let pricingVersion: string | undefined;

export function rateTableVersion(nowMs = Date.now()): string {
  const activeTariffs = getActivePricingTariffs();
  const promoSig = activePromoSignature(activeTariffs, nowMs);
  const nextKey = `${activeTariffs?.revision ?? "compiled"}|${promoSig}`;
  if (!pricingVersion || pricingVersionKey !== nextKey) {
    pricingVersionKey = nextKey;
    pricingVersion = createHash("sha256")
      .update(
        JSON.stringify([
          "generation-quote-v3",
          BERRYON_USAGE_MARKUP_RATE,
          IMAGE_MODEL_PRICING_MAP,
          VIDEO_MODEL_PRICING_MAP,
          PRICING_PROFILES,
          activeTariffs,
          promoSig,
        ]),
      )
      .digest("hex")
      .slice(0, 16);
  }
  return pricingVersion;
}

export function setPricingTariffsReaderForTests(
  reader: PricingTariffsConditionalReader | null,
): void {
  customReader = reader;
}

export function resetPricingTariffsLoaderForTests(): void {
  cachedEtag = undefined;
  expiresAtMs = 0;
  inFlightRefresh = null;
  customReader = null;
  pricingVersionKey = undefined;
  pricingVersion = undefined;
  setActivePricingTariffs(null);
}

function shouldSkipTariffLoad(): boolean {
  if (isSelfHostMode()) return true;
  if (process.env.PRICING_TARIFFS_R2_DISABLED === "1") return true;
  if (customReader) return false;
  if (process.env.NODE_ENV === "test" && process.env.PRICING_TARIFFS_IN_TEST !== "1") return true;
  return !isR2Configured();
}

export async function refreshPricingTariffsIfStale(options?: {
  force?: boolean;
  nowMs?: number;
}): Promise<PricingTariffSnapshot | null> {
  if (shouldSkipTariffLoad()) {
    return isSelfHostMode() ? null : getActivePricingTariffs();
  }
  const nowMs = options?.nowMs ?? Date.now();
  if (!options?.force && nowMs < expiresAtMs) {
    return getActivePricingTariffs();
  }
  if (inFlightRefresh) {
    return inFlightRefresh;
  }
  const reader = customReader ?? readR2JsonConditional;
  let currentPromise: Promise<PricingTariffSnapshot | null> | null = null;
  currentPromise = (async () => {
    try {
      const result = await reader({
        key: PRICING_TARIFFS_CURRENT_KEY,
        ifNoneMatch: options?.force ? undefined : cachedEtag,
        maxBytes: PRICING_TARIFFS_MAX_BYTES,
        timeoutMs: PRICING_TARIFFS_TIMEOUT_MS,
      });
      if (result.status === "not_modified") {
        if (result.etag) cachedEtag = result.etag;
        expiresAtMs = nowMs + PRICING_TARIFFS_TTL_MS;
        return getActivePricingTariffs();
      }
      if (result.status === "not_found") {
        cachedEtag = undefined;
        setActivePricingTariffs(null);
        expiresAtMs = nowMs + PRICING_TARIFFS_TTL_MS;
        return null;
      }
      const parsed = pricingTariffSnapshotSchema.parse(JSON.parse(result.text));
      cachedEtag = result.etag;
      setActivePricingTariffs(parsed);
      expiresAtMs = nowMs + PRICING_TARIFFS_TTL_MS;
      return parsed;
    } catch (error) {
      expiresAtMs = nowMs + PRICING_TARIFFS_ERROR_BACKOFF_MS;
      appLogger.warn(
        {
          event: "pricing_tariffs_refresh_failed",
          error: error instanceof Error ? error.message : String(error),
        },
        "Failed to refresh pricing tariffs from R2; retaining previous snapshot",
      );
      return getActivePricingTariffs();
    } finally {
      if (inFlightRefresh === currentPromise) {
        inFlightRefresh = null;
      }
    }
  })();
  inFlightRefresh = currentPromise;
  return currentPromise;
}
