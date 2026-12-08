import {
  BERRYON_MAX_TOPUP_USD,
  BERRYON_MIN_TOPUP_USD,
  BERRYON_TOPUP_FEE_RATE,
  BERRYON_TOPUP_FIXED_FEE_USD,
  MICRO_USD_PER_USD,
  SIGNUP_BONUS_MICRO_USD,
} from "@repo/shared";

/**
 * Formats a supplier list price exactly, with no rounding: `$0.015`, `$0.0175`,
 * `$1.1475`, `$2.00`. Trailing zeros are dropped but at least two decimals stay.
 * Prices are integer micro-USD, so six decimals always represent them exactly.
 */
export function formatQuoteUsd(microUsd: number): string {
  const dollars = microUsd / MICRO_USD_PER_USD;
  const sign = dollars < 0 ? "-" : "";
  const [whole = "0", fraction = ""] = Math.abs(dollars).toFixed(6).split(".");
  const trimmed = fraction.replace(/0+$/, "");
  return `${sign}$${whole}.${trimmed.padEnd(2, "0")}`;
}

const formatWholeUsd = (usd: number) => `$${usd.toLocaleString("en-US")}`;
const feePercent = `${Number((BERRYON_TOPUP_FEE_RATE * 100).toFixed(2))}%`;
const fixedFee = formatQuoteUsd(BERRYON_TOPUP_FIXED_FEE_USD * MICRO_USD_PER_USD);

/** Billing facts for public copy, derived from the same constants checkout uses. */
export const MARKETING_BILLING = {
  signupBalance: formatQuoteUsd(SIGNUP_BONUS_MICRO_USD),
  minTopUp: formatWholeUsd(BERRYON_MIN_TOPUP_USD),
  maxTopUp: formatWholeUsd(BERRYON_MAX_TOPUP_USD),
  feeRate: feePercent,
  fixedFee,
  /** "5.5% + $0.40" */
  topUpFee: `${feePercent} + ${fixedFee}`,
} as const;
