import { getActivePricingTariffs, type PricingTariffSnapshot } from "@repo/shared";
import { Hono } from "hono";
import { DesktopCloudError, desktopTariffs } from "../lib/desktop-cloud-client";
import { isDesktopCloud } from "../lib/desktop-cloud-session";
import { isDesktopMode } from "../lib/desktop-security";
import { rateTableVersion, refreshPricingTariffsIfStale } from "../lib/pricing-tariffs-loader";
import { err, ok } from "../lib/response";
import { isSelfHostMode } from "../lib/self-host-mode";

function legacyPricingTariffSnapshot(
  snapshot: PricingTariffSnapshot,
): Omit<PricingTariffSnapshot, "videoModels"> {
  const { videoModels: _videoModels, ...legacy } = snapshot;
  return legacy;
}

const pricingTariffsRoute = new Hono().get("/", async (c) => {
  if (isDesktopCloud()) {
    c.header("Cache-Control", "no-store");
    try {
      return ok(c, await desktopTariffs());
    } catch (error) {
      if (error instanceof DesktopCloudError)
        return err(c, error.status, error.message, error.code);
      throw error;
    }
  }
  if (isSelfHostMode()) {
    c.header("Cache-Control", isDesktopMode() ? "no-store" : "public, max-age=300");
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
