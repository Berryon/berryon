import { LEGACY_CREDIT_MICRO_USD, SIGNUP_BONUS_MICRO_USD } from "@repo/shared";

/**
 * Interim bridge until the marketing copy moves to USD: marketing pages still
 * say "credits", so their numbers are shown in $0.01 units (the rate balances
 * were converted at). Rounded to two decimals; fractions mean sub-cent prices.
 */
export function toLegacyCreditUnits(microUsd: number): number {
  return Math.round((microUsd / LEGACY_CREDIT_MICRO_USD) * 100) / 100;
}

/** The $1 signup balance in $0.01 units. */
export const SIGNUP_BALANCE_LEGACY_CREDIT_UNITS = SIGNUP_BONUS_MICRO_USD / LEGACY_CREDIT_MICRO_USD;

/** Daily grants no longer exist. */
export const DAILY_GRANT_LEGACY_CREDIT_UNITS = 0;
