import { getActivePricingTariffs, type PricingTariffSnapshot } from "@repo/shared";
import { Hono } from "hono";
import { rateTableVersion, refreshPricingTariffsIfStale } from "../lib/pricing-tariffs-loader";
import { ok } from "../lib/response";
import { isSelfHostMode } from "../lib/self-host-mode";

function legacyPricingTariffSnapshot(
  snapshot: PricingTariffSnapshot,
): Omit<PricingTariffSnapshot, "videoModels"> {
  const { videoModels: _videoModels, ...legacy } = snapshot;
  return legacy;
}

const pricingTariffsRoute = new Hono().get("/", async (c) => {
  if (isSelfHostMode()) {
    c.header("Cache-Control", "public, max-age=300");
    return ok(c, { tariffs: null, pricingVersion: rateTableVersion() });
  }
  await refreshPricingTariffsIfStale();
  c.header("Cache-Control", "no-store");
  const snapshot = getActivePricingTariffs();
  const includeCatalog = c.req.query("catalog") === "1";
  return ok(c, {
    tariffs: snapshot ? (includeCatalog ? snapshot : legacyPricingTariffSnapshot(snapshot)) : null,
    pricingVersion: rateTableVersion(),
  });
});

export default pricingTariffsRoute;
