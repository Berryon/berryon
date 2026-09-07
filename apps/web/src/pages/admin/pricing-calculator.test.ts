import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  calculateCostBasis,
  calculatePayAsYouGoRows,
  calculateSubscriptionRows,
  convertCurrency,
  type ExchangeRates,
} from "./pricing-calculator";

const exchangeRates: ExchangeRates = {
  usd: 1,
  gbp: 0.8,
  eur: 0.9,
  cny: 7.2,
};

describe("admin pricing calculator", () => {
  it("converts supported currencies through editable USD exchange rates", () => {
    assert.equal(convertCurrency({ amount: 10, from: "usd", to: "gbp", exchangeRates }), 8);
    assert.equal(convertCurrency({ amount: 8, from: "gbp", to: "usd", exchangeRates }), 10);
    assert.equal(convertCurrency({ amount: 8, from: "gbp", to: "eur", exchangeRates }), 9);
    assert.equal(convertCurrency({ amount: 72, from: "cny", to: "eur", exchangeRates }), 9);
  });

  it("calculates the cost basis in the selected billing currency", () => {
    const costBasis = calculateCostBasis({
      creditsPerCostUnit: 200,
      costCurrency: "usd",
      billingCurrency: "eur",
      exchangeRates,
    });

    assert.equal(costBasis.costPerCreditInCostCurrency, 0.005);
    assert.equal(costBasis.costPerCreditInBillingCurrency, 0.0045);
  });

  it("prices credit packages without assuming GBP revenue", () => {
    const [row] = calculatePayAsYouGoRows({
      packages: [{ id: "usd-pack", name: "USD Pack", credits: 1000, price: 10 }],
      costPerCreditInBillingCurrency: 0.004,
    });

    assert.equal(row.perCredit, 0.01);
    assert.equal(row.creditsPerBillingUnit, 100);
    assert.equal(row.profit, 6);
    assert.equal(row.margin, 0.6);
  });

  it("models recurring and first-invoice subscription credit grants", () => {
    const [row] = calculateSubscriptionRows({
      plans: [
        {
          id: "creator",
          name: "Creator",
          monthlyCredits: 3000,
          monthlyPrice: 20,
          welcomeCredits: 500,
        },
      ],
      payAsYouGoBaselinePerCredit: 0.01,
      costPerCreditInBillingCurrency: 0.004,
      minMargin: 0.3,
    });

    assert.equal(row.recurringProfit, 8);
    assert.equal(row.recurringMargin, 0.4);
    assert.equal(row.firstInvoiceProfit, 6);
    assert.equal(row.firstInvoiceMargin, 0.3);
    assert.equal(row.recurringCreditsPerBillingUnit, 150);
    assert.equal(row.firstInvoiceCreditsPerBillingUnit, 175);
    assert.equal(Math.round(row.recurringDiscount * 1000) / 1000, 0.333);
    assert.equal(row.marginFloorCredits, 3500);
  });

  it("accepts subscription credits aligned to the 8-credit image unit", () => {
    const [row] = calculateSubscriptionRows({
      plans: [
        {
          id: "starter",
          name: "Starter",
          monthlyCredits: 2080,
          monthlyPrice: 19,
          welcomeCredits: 0,
        },
      ],
      payAsYouGoBaselinePerCredit: 0.01,
      costPerCreditInBillingCurrency: 0.004,
      minMargin: 0.3,
    });

    assert.equal(row.validMonthlyCredits, true);
    assert.equal(row.validWelcomeCredits, true);
  });
});
