import {
  activePromoSignature,
  getActivePricingTariffs,
  getPricingTariffStoreVersion,
  PRICING_TARIFFS_CURRENT_KEY,
  type PricingTariffSnapshot,
  pricingTariffSnapshotSchema,
  setActivePricingTariffs,
} from "@repo/shared";
import { desktopTariffs } from "./desktop-cloud-client";
import { isDesktopCloud } from "./desktop-cloud-session";
import { appLogger } from "./logger";
import { computePricingVersionHex } from "./pricing-version";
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
  const nextKey = `${getPricingTariffStoreVersion()}|${promoSig}`;
  if (!pricingVersion || pricingVersionKey !== nextKey) {
    pricingVersionKey = nextKey;
    pricingVersion = computePricingVersionHex(activeTariffs, nowMs);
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
  return !process.env.PRICING_TARIFF_R2_BUCKET?.trim();
}

export class PricingUnavailableError extends Error {
  constructor() {
    super("Pricing temporarily unavailable");
  }
}

function requireSnapshot(): PricingTariffSnapshot {
  const snapshot = getActivePricingTariffs();
  if (!snapshot) throw new PricingUnavailableError();
  return snapshot;
}

export async function refreshPricingTariffsIfStale(options?: {
  force?: boolean;
  nowMs?: number;
}): Promise<PricingTariffSnapshot | null> {
  if (isDesktopCloud()) {
    const { tariffs } = await desktopTariffs();
    setActivePricingTariffs(tariffs);
    return tariffs;
  }
  if (shouldSkipTariffLoad()) {
    return isSelfHostMode() ? null : getActivePricingTariffs();
  }
  const nowMs = options?.nowMs ?? Date.now();
  if (!options?.force && nowMs < expiresAtMs) {
    return requireSnapshot();
  }
  if (inFlightRefresh) {
    return inFlightRefresh;
  }
  const reader = customReader ?? readR2JsonConditional;
  const currentPromise = (async () => {
    try {
      if (!customReader && !isR2Configured()) throw new Error("Tariff storage is not configured");
      const result = await reader({
        key: PRICING_TARIFFS_CURRENT_KEY,
        ifNoneMatch: options?.force ? undefined : cachedEtag,
        maxBytes: PRICING_TARIFFS_MAX_BYTES,
        timeoutMs: PRICING_TARIFFS_TIMEOUT_MS,
      });
      if (result.status === "not_modified") {
        if (result.etag) cachedEtag = result.etag;
        expiresAtMs = nowMs + PRICING_TARIFFS_TTL_MS;
        return requireSnapshot();
      }
      if (result.status === "not_found") {
        throw new Error("Missing current tariff snapshot");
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
      return requireSnapshot();
    }
  })();
  inFlightRefresh = currentPromise;
  try {
    return await currentPromise;
  } finally {
    if (inFlightRefresh === currentPromise) inFlightRefresh = null;
  }
}
