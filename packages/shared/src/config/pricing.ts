/**
 * Credit package pricing configuration
 * Hardcoded for simplicity - change here and redeploy to update pricing
 */

import { applyEarlyBirdDiscountCents } from "./plans";

// Dual-parity credit pricing model:
// - Usage & PAYG non-expiring top-up parity: 1 credit = $0.01 USD (100 credits per $1.00 USD),
//   with a +5.5% platform/processing fee + $0.40 fixed Stripe fee ($10.00 minimum top-up).
// - Legacy credit packages (Starter / Standard / Power): sold in USD cents with early-bird
//   discount (`bonusPercent` is the rounded reduction in list-price cost per credit vs. Starter):
//     Starter:  1000 credits  / $12 = $0.01200/credit (baseline)
//     Standard: 3200 credits  / $36 = $0.01125/credit (+6% value)
//     Power:   10000 credits  / $99 = $0.00990/credit (+18% value)
export const CREDIT_PACKAGES = [
  {
    id: "starter",
    name: "Starter Pack",
    description: "Low-friction first purchase for trying the platform",
    credits: 1000,
    listPrice: 1200,
    price: applyEarlyBirdDiscountCents(1200),
    currency: "usd",
    popular: false,
    bonusPercent: 0,
  },
  {
    id: "professional",
    name: "Standard Pack",
    description: "Balanced pack for repeat usage",
    credits: 3200,
    listPrice: 3600,
    price: applyEarlyBirdDiscountCents(3600),
    currency: "usd",
    popular: true,
    bonusPercent: 6,
  },
  {
    id: "enterprise",
    name: "Power Pack",
    description: "High-volume pack for power users",
    credits: 10000,
    listPrice: 9900,
    price: applyEarlyBirdDiscountCents(9900),
    currency: "usd",
    popular: false,
    bonusPercent: 18,
  },
] as const;

export type CreditPackage = (typeof CREDIT_PACKAGES)[number];

/**
 * Helper to find package by ID
 */
export function getCreditPackage(packageId: string): CreditPackage | undefined {
  return CREDIT_PACKAGES.find((pkg) => pkg.id === packageId);
}

/**
 * OpenRouter-style pay-as-you-go non-expiring top-up pricing
 * 1 credit = $0.01 USD (matching upstream supplier public list prices).
 */
export const BERRYON_TOPUP_FEE_RATE = 0.055;
export const BERRYON_TOPUP_FIXED_FEE_USD = 0.4;
export const BERRYON_MIN_TOPUP_USD = 10;
export const BERRYON_CREDIT_PARITY_USD = 0.01;

export interface TopUpChargeBreakdown {
  creditBalanceUsd: number;
  platformFeeUsd: number;
  fixedFeeUsd: number;
  totalChargeUsd: number;
  creditsGranted: number;
  expires: false;
}

/**
 * Computes the Stripe charge breakdown and granted credits for a pay-as-you-go top-up.
 */
export function calculateTopUpChargeUsd(creditBalanceUsd: number): TopUpChargeBreakdown {
  if (!Number.isFinite(creditBalanceUsd) || creditBalanceUsd < BERRYON_MIN_TOPUP_USD) {
    throw new Error(
      `Top-up amount must be a finite number of at least $${BERRYON_MIN_TOPUP_USD.toFixed(2)}`,
    );
  }

  const creditBalanceCents = Math.round(creditBalanceUsd * 100);
  const platformFeeCents = Math.round(creditBalanceCents * BERRYON_TOPUP_FEE_RATE);
  const fixedFeeCents = Math.round(BERRYON_TOPUP_FIXED_FEE_USD * 100);
  const totalChargeCents = creditBalanceCents + platformFeeCents + fixedFeeCents;
  const creditsGranted = Math.round(creditBalanceUsd / BERRYON_CREDIT_PARITY_USD);

  return {
    creditBalanceUsd: creditBalanceCents / 100,
    platformFeeUsd: platformFeeCents / 100,
    fixedFeeUsd: fixedFeeCents / 100,
    totalChargeUsd: totalChargeCents / 100,
    creditsGranted,
    expires: false as const,
  };
}
