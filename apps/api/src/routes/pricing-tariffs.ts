import { getActivePricingTariffs } from "@repo/shared";
import { Hono } from "hono";
import { rateTableVersion, refreshPricingTariffsIfStale } from "../lib/pricing-tariffs-loader";
import { ok } from "../lib/response";
import { isSelfHostMode } from "../lib/self-host-mode";

const pricingTariffsRoute = new Hono().get("/", async (c) => {
  if (isSelfHostMode()) {
    c.header("Cache-Control", "public, max-age=300");
    return ok(c, { tariffs: null, pricingVersion: rateTableVersion() });
  }
  await refreshPricingTariffsIfStale();
  c.header("Cache-Control", "public, max-age=30, stale-while-revalidate=60");
  return ok(c, {
    tariffs: getActivePricingTariffs(),
    pricingVersion: rateTableVersion(),
  });
});

export default pricingTariffsRoute;
