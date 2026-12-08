import { LEGACY_CREDIT_MICRO_USD } from "@repo/shared";

/**
 * Converts micro-USD to $0.01 units. Only analytics (`estimated_credits`) and the
 * public components under `apps/web/src` still use it; remove it with them.
 * Rounded to two decimals; fractions mean sub-cent prices.
 */
export function toLegacyCreditUnits(microUsd: number): number {
  return Math.round((microUsd / LEGACY_CREDIT_MICRO_USD) * 100) / 100;
}
