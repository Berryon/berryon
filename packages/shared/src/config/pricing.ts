/**
 * Pay-as-you-go pricing.
 *
 * Top-ups have no fee: the user picks an amount of at least $10, pays exactly
 * that amount, and the balance grows by exactly that amount.
 *
 * Usage is charged at the supplier's cost plus a flat platform margin. The
 * margin pays for payment processing, hosting, storage and support. Self-host
 * has no balance, so it never pays this margin.
 */

import { isWholeCentsUsd, MICRO_USD_PER_USD } from "./billing";

/** Margin added to every supplier cost charged from the balance. */
export const BERRYON_USAGE_MARKUP_RATE = 0.2;
export const BERRYON_MIN_TOPUP_USD = 10;
export const BERRYON_MAX_TOPUP_USD = 5_000;

/** The price charged from the balance for a supplier cost, in integer micro-USD. */
export function applyUsageMarkupMicroUsd(supplierMicroUsd: number): number {
  return Math.max(0, Math.round(supplierMicroUsd * (1 + BERRYON_USAGE_MARKUP_RATE)));
}

/**
 * The supplier cost behind a marked-up charge. Exact for any charge produced by
 * `applyUsageMarkupMicroUsd`, because its rounding error is under half a unit.
 */
export function supplierMicroUsdFromCharge(chargedMicroUsd: number): number {
  return Math.max(0, Math.round(chargedMicroUsd / (1 + BERRYON_USAGE_MARKUP_RATE)));
}

/** The price charged from the balance for a supplier cost in USD. Not rounded. */
export function applyUsageMarkupUsd(supplierUsd: number): number {
  return supplierUsd * (1 + BERRYON_USAGE_MARKUP_RATE);
}

export interface TopUpChargeBreakdown {
  /** Amount added to the balance, in USD. Equal to the amount charged. */
  balanceUsd: number;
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

  const cents = Math.round(amountUsd * 100);
  return {
    balanceUsd: cents / 100,
    totalChargeUsd: cents / 100,
    balanceMicroUsd: cents * (MICRO_USD_PER_USD / 100),
    totalChargeCents: cents,
  };
}
