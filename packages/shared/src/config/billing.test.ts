import { describe, expect, it } from "vitest";
import {
  formatBalanceUsd,
  formatCostUsd,
  LEGACY_CREDIT_MICRO_USD,
  legacyCreditsToMicroUsd,
  SIGNUP_BONUS_MICRO_USD,
  usdToMicroUsd,
} from "./billing";

describe("micro-USD billing helpers", () => {
  it("converts list USD to integer micro-USD without rounding to cents", () => {
    expect(usdToMicroUsd(0.015)).toBe(15_000);
    expect(usdToMicroUsd(0.0175)).toBe(17_500);
    expect(usdToMicroUsd(0.0029)).toBe(2_900);
    expect(usdToMicroUsd(0.001)).toBe(1_000);
    expect(usdToMicroUsd(1)).toBe(1_000_000);
  });

  it("converts legacy credits at $0.01 each and grants $0.30 on eligible signup", () => {
    expect(LEGACY_CREDIT_MICRO_USD).toBe(10_000);
    expect(legacyCreditsToMicroUsd(123)).toBe(1_230_000);
    expect(SIGNUP_BONUS_MICRO_USD).toBe(300_000);
  });

  it("formats balances to the cent without rounding up", () => {
    expect(formatBalanceUsd(0)).toBe("$0.00");
    expect(formatBalanceUsd(1_000_000)).toBe("$1.00");
    expect(formatBalanceUsd(12_349_999)).toBe("$12.34");
    expect(formatBalanceUsd(-50_000)).toBe("-$0.05");
  });

  it("formats run costs to a tenth of a cent, never below the charge", () => {
    expect(formatCostUsd(15_000)).toBe("$0.015");
    expect(formatCostUsd(17_500)).toBe("$0.018");
    expect(formatCostUsd(710_000)).toBe("$0.710");
    expect(formatCostUsd(0)).toBe("$0.000");
    expect(formatCostUsd(400)).toBe("$0.001");
    expect(formatCostUsd(64_560)).toBe("$0.065");
    expect(formatCostUsd(6_370)).toBe("$0.007");
  });
});
