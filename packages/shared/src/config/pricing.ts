/**
 * Pay-as-you-go top-up pricing.
 *
 * The user picks an amount of at least $10 and pays the amount plus a 5.5%
 * fee and a fixed $0.40. The balance grows by exactly the amount.
 */

import { isWholeCentsUsd, MICRO_USD_PER_USD } from "./billing";

export const BERRYON_TOPUP_FEE_RATE = 0.055;
export const BERRYON_TOPUP_FIXED_FEE_USD = 0.4;
export const BERRYON_MIN_TOPUP_USD = 10;
export const BERRYON_MAX_TOPUP_USD = 5_000;

export interface TopUpChargeBreakdown {
  /** Amount added to the balance, in USD. */
  balanceUsd: number;
  platformFeeUsd: number;
  fixedFeeUsd: number;
  /** Amount charged by Stripe, in USD. */
  totalChargeUsd: number;
  /** Amount added to the balance, in micro-USD. */
  balanceMicroUsd: number;
  /** Amount charged by Stripe, in cents. */
  totalChargeCents: number;
}

export function isValidTopUpAmountUsd(amountUsd: number): boolean {
  return (
    isWholeCentsUsd(amountUsd) &&
    amountUsd >= BERRYON_MIN_TOPUP_USD &&
    amountUsd <= BERRYON_MAX_TOPUP_USD
  );
}

/**
 * Computes the Stripe charge and balance grant for a top-up. Amounts are whole
 * cents between the minimum and maximum top-up.
 */
export function calculateTopUpChargeUsd(amountUsd: number): TopUpChargeBreakdown {
  if (!isValidTopUpAmountUsd(amountUsd)) {
    throw new Error(
      `Top-up amount must be whole cents between $${BERRYON_MIN_TOPUP_USD.toFixed(2)} and $${BERRYON_MAX_TOPUP_USD.toFixed(2)}`,
    );
  }

  const balanceCents = Math.round(amountUsd * 100);
  const platformFeeCents = Math.round(balanceCents * BERRYON_TOPUP_FEE_RATE);
  const fixedFeeCents = Math.round(BERRYON_TOPUP_FIXED_FEE_USD * 100);
  const totalChargeCents = balanceCents + platformFeeCents + fixedFeeCents;

  return {
    balanceUsd: balanceCents / 100,
    platformFeeUsd: platformFeeCents / 100,
    fixedFeeUsd: fixedFeeCents / 100,
    totalChargeUsd: totalChargeCents / 100,
    balanceMicroUsd: balanceCents * (MICRO_USD_PER_USD / 100),
    totalChargeCents,
  };
}
