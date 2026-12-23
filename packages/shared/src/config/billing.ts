/**
 * Billing configuration.
 *
 * All money is integer micro-USD (1 USD = 1,000,000 µ$). Balances, ledger
 * entries, reservations and quotes all use this unit.
 */

export const MICRO_USD_PER_USD = 1_000_000;

/** Legacy credits converted at $0.01 each when balances moved to USD. */
export const LEGACY_CREDIT_MICRO_USD = 10_000;

/** Balance granted to eligible new OAuth accounts ($0.30). */
export const SIGNUP_BONUS_MICRO_USD = 300_000;

/** Balance ledger entry types written by current code. */
export const BALANCE_LEDGER_TYPES = [
  "signup_bonus",
  "purchase",
  "generation",
  "generation_refund",
  "inpaint",
  "inpaint_refund",
  "upscale",
  "upscale_refund",
  "background_remove",
  "background_remove_refund",
  "decompose",
  "decompose_refund",
  "video",
  "video_refund",
  "manual_grant",
  "credit_conversion",
  "agent_run",
  "brand_manual_extraction",
  "tts",
  "flow_ai",
] as const;

export type BalanceLedgerType = (typeof BALANCE_LEDGER_TYPES)[number];

/** Types found in the legacy `credit_records` table. Read-only history. */
export const LEGACY_CREDIT_RECORD_TYPES = [
  "signup_bonus",
  "purchase",
  "generation",
  "generation_refund",
  "inpaint",
  "inpaint_refund",
  "upscale",
  "upscale_refund",
  "background_remove",
  "background_remove_refund",
  "decompose",
  "decompose_free",
  "decompose_refund",
  "video",
  "video_refund",
  "manual_grant",
  "referral",
  "daily_grant",
  "daily_expire",
  "subscription_grant",
  "subscription_expire",
] as const;

export type LegacyCreditRecordType = (typeof LEGACY_CREDIT_RECORD_TYPES)[number];

/**
 * Converts a USD price to integer micro-USD. Rounds only below one micro-dollar
 * to absorb floating-point noise (0.0175 * 1e6 = 17500.000000000004).
 */
export function usdToMicroUsd(usd: number): number {
  return Math.round(usd * MICRO_USD_PER_USD);
}

/**
 * Splits a task reservation into the final charge and the refund when the
 * actual price is known only after completion. The charge is rounded to whole
 * micro-USD and clamped to [0, reserved], so charge + refund = reserved.
 * Throws on a non-finite actual price instead of writing NaN to the ledger.
 */
export function splitReservationMicroUsd(
  reservedMicroUsd: number,
  actualMicroUsd: number,
): { chargedMicroUsd: number; refundedMicroUsd: number } {
  if (!Number.isSafeInteger(reservedMicroUsd) || reservedMicroUsd < 0) {
    throw new Error("reservedMicroUsd must be a non-negative integer number of micro-USD");
  }
  if (!Number.isFinite(actualMicroUsd)) {
    throw new Error("actualMicroUsd must be a finite number of micro-USD");
  }
  const chargedMicroUsd = Math.max(0, Math.min(reservedMicroUsd, Math.round(actualMicroUsd)));
  return { chargedMicroUsd, refundedMicroUsd: reservedMicroUsd - chargedMicroUsd };
}

/** True when a USD amount is a whole number of cents. */
export function isWholeCentsUsd(usd: number): boolean {
  return Number.isFinite(usd) && Math.abs(Math.round(usd * 100) - usd * 100) < 1e-6;
}

export function microUsdToUsd(microUsd: number): number {
  return microUsd / MICRO_USD_PER_USD;
}

export function legacyCreditsToMicroUsd(credits: number): number {
  return credits * LEGACY_CREDIT_MICRO_USD;
}

/**
 * Formats a balance to the cent, rounding toward zero so the UI never shows
 * more money than the account holds: `$12.34`, `-$0.05`.
 */
export function formatBalanceUsd(microUsd: number): string {
  const cents = Math.trunc(microUsd / 10_000);
  const sign = cents < 0 ? "-" : "";
  return `${sign}$${(Math.abs(cents) / 100).toFixed(2)}`;
}

/**
 * Formats a per-run cost to $0.001. Non-zero costs below $0.0005 show as
 * `<$0.001` so they never read as free.
 */
export function formatCostUsd(microUsd: number): string {
  const abs = Math.abs(microUsd);
  const sign = microUsd < 0 ? "-" : "";
  if (abs > 0 && abs < 500) return `${sign}<$0.001`;
  return `${sign}$${(Math.round(abs / 1_000) / 1_000).toFixed(3)}`;
}
