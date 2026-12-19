import { createHash } from "node:crypto";
import {
  activePromoSignature,
  BERRYON_USAGE_MARKUP_RATE,
  canonicalTariffJson,
  IMAGE_MODEL_PRICING_MAP,
  PRICING_PROFILES,
  type PricingTariffSnapshot,
  VIDEO_MODEL_PRICING_MAP,
} from "@repo/shared";

export function computePricingVersionHex(
  snapshot: PricingTariffSnapshot | null,
  nowMs = Date.now(),
): string {
  const table: unknown[] = [
    "generation-quote-v3",
    BERRYON_USAGE_MARKUP_RATE,
    IMAGE_MODEL_PRICING_MAP,
    VIDEO_MODEL_PRICING_MAP,
    PRICING_PROFILES,
  ];
  if (snapshot) table.push(canonicalTariffJson(snapshot), activePromoSignature(snapshot, nowMs));
  return createHash("sha256").update(JSON.stringify(table)).digest("hex").slice(0, 16);
}
