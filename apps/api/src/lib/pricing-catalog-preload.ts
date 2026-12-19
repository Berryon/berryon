import type { Context, Next } from "hono";
import { PricingUnavailableError, refreshPricingTariffsIfStale } from "./pricing-tariffs-loader";
import { err } from "./response";

export async function preloadPricingTariffsForCatalog(c: Context, next: Next) {
  try {
    await refreshPricingTariffsIfStale();
  } catch (error) {
    if (error instanceof PricingUnavailableError) {
      return err(c, 503, error.message, "PRICING_UNAVAILABLE");
    }
    throw error;
  }
  await next();
}
