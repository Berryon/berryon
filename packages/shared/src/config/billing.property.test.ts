/**
 * Bug class: a settlement that charges more than the reservation, refunds money that was never
 * reserved, or writes a fractional or NaN amount to the ledger.
 * Guards: b4c70ce40 (refund pre-submission failures), 841533d79 (settle in micro-USD),
 * 076f076b7 (settle preparation failures). Both settlement paths, `apps/api` balance-service and
 * the generation-runtime Workflow adapter, use `splitReservationMicroUsd`.
 *
 * Properties: for any reservation and any finite actual price, the charge is a whole number of
 * micro-USD in [0, reserved], charge + refund = reserved, and the charge equals the rounded
 * actual price whenever that fits. A non-finite actual price is rejected.
 *
 * Balances are USD, so the second group checks the decimal boundaries where binary floating
 * point can drift (0.1 + 0.2 !== 0.3): whole-cent amounts reached by float arithmetic convert to
 * exact cents and micro-USD, micro-USD round-trips through USD, and displayed amounts never
 * exceed what the account holds.
 */
import fc from "fast-check";
import { describe, expect, it } from "vitest";
import {
  formatBalanceUsd,
  formatCostUsd,
  isWholeCentsUsd,
  microUsdToUsd,
  splitReservationMicroUsd,
  usdToMicroUsd,
} from "./billing";
import { BERRYON_MAX_TOPUP_USD, BERRYON_MIN_TOPUP_USD, calculateTopUpChargeUsd } from "./pricing";

const reserved = fc.oneof(
  fc.constant(0),
  fc.integer({ min: 1, max: 50_000_000 }),
  fc.constant(Number.MAX_SAFE_INTEGER),
);
const finiteActual = fc.oneof(
  fc.integer({ min: -1_000_000, max: 60_000_000 }),
  fc.double({ min: -1e9, max: 1e9, noNaN: true, noDefaultInfinity: true }),
  fc.constantFrom(-0, 0.5, -0.5, 1.5, Number.MAX_VALUE, -Number.MAX_VALUE),
);

describe("reservation settlement properties", () => {
  it("charges a whole amount within the reservation and refunds exactly the rest", () => {
    fc.assert(
      fc.property(reserved, finiteActual, (reservedMicroUsd, actualMicroUsd) => {
        const { chargedMicroUsd, refundedMicroUsd } = splitReservationMicroUsd(
          reservedMicroUsd,
          actualMicroUsd,
        );
        expect(Number.isSafeInteger(chargedMicroUsd)).toBe(true);
        expect(Number.isSafeInteger(refundedMicroUsd)).toBe(true);
        expect(Object.is(chargedMicroUsd, -0)).toBe(false);
        expect(chargedMicroUsd).toBeGreaterThanOrEqual(0);
        expect(chargedMicroUsd).toBeLessThanOrEqual(reservedMicroUsd);
        expect(refundedMicroUsd).toBeGreaterThanOrEqual(0);
        expect(chargedMicroUsd + refundedMicroUsd).toBe(reservedMicroUsd);
      }),
      { numRuns: 2000 },
    );
  });

  it("charges the rounded actual price whenever it fits inside the reservation", () => {
    fc.assert(
      fc.property(reserved, finiteActual, (reservedMicroUsd, actualMicroUsd) => {
        const rounded = Math.round(actualMicroUsd) + 0; // + 0 folds -0 into 0
        fc.pre(rounded >= 0 && rounded <= reservedMicroUsd);
        expect(splitReservationMicroUsd(reservedMicroUsd, actualMicroUsd).chargedMicroUsd).toBe(
          rounded,
        );
      }),
    );
  });

  it("never charges more when the actual price is higher", () => {
    fc.assert(
      fc.property(reserved, finiteActual, finiteActual, (reservedMicroUsd, a, b) => {
        const [low, high] = a <= b ? [a, b] : [b, a];
        expect(
          splitReservationMicroUsd(reservedMicroUsd, high).chargedMicroUsd,
        ).toBeGreaterThanOrEqual(splitReservationMicroUsd(reservedMicroUsd, low).chargedMicroUsd);
      }),
    );
  });

  it("rejects a non-finite actual price or an invalid reservation instead of settling it", () => {
    fc.assert(
      fc.property(
        reserved,
        fc.constantFrom(Number.NaN, Number.POSITIVE_INFINITY, Number.NEGATIVE_INFINITY),
        (reservedMicroUsd, actualMicroUsd) => {
          expect(() => splitReservationMicroUsd(reservedMicroUsd, actualMicroUsd)).toThrow();
        },
      ),
    );
    fc.assert(
      fc.property(
        fc.oneof(
          fc.integer({ max: -1 }),
          fc.double({ noInteger: true }),
          fc.constant(Number.MAX_SAFE_INTEGER + 2),
        ),
        finiteActual,
        (reservedMicroUsd, actualMicroUsd) => {
          expect(() => splitReservationMicroUsd(reservedMicroUsd, actualMicroUsd)).toThrow();
        },
      ),
    );
  });
});

describe("USD decimal precision properties", () => {
  const MIN_CENTS = BERRYON_MIN_TOPUP_USD * 100;
  const MAX_CENTS = BERRYON_MAX_TOPUP_USD * 100;
  /** A whole-cent USD amount reached the way UI code reaches it: by summing float parts. */
  const floatSummedCents = fc
    .array(fc.integer({ min: 1, max: 99_999 }), { minLength: 1, maxLength: 5 })
    .map((parts) => ({
      cents: parts.reduce((sum, part) => sum + part, 0),
      usd: parts.reduce((sum, part) => sum + part / 100, 0),
    }));

  it("credits exactly the paid cents for any top-up, however its USD float was computed", () => {
    fc.assert(
      fc.property(floatSummedCents, ({ cents, usd }) => {
        fc.pre(cents >= MIN_CENTS && cents <= MAX_CENTS);
        expect(isWholeCentsUsd(usd)).toBe(true);
        const charge = calculateTopUpChargeUsd(usd);
        expect(charge.totalChargeCents).toBe(cents);
        expect(charge.balanceMicroUsd).toBe(cents * 10_000);
        expect(Number.isSafeInteger(charge.balanceMicroUsd)).toBe(true);
      }),
      { numRuns: 2000 },
    );
  });

  it("rejects top-ups that are not whole cents", () => {
    fc.assert(
      fc.property(
        fc.integer({ min: MIN_CENTS, max: MAX_CENTS - 1 }),
        fc.integer({ min: 1, max: 9 }),
        (cents, tenthOfCent) => {
          expect(() => calculateTopUpChargeUsd((cents * 10 + tenthOfCent) / 1000)).toThrow();
        },
      ),
    );
  });

  it("round-trips any micro-USD amount through USD exactly", () => {
    fc.assert(
      fc.property(fc.integer({ min: -1e12, max: 1e12 }), (microUsd) => {
        expect(usdToMicroUsd(microUsdToUsd(microUsd))).toBe(microUsd);
      }),
      { numRuns: 1000 },
    );
  });

  it("converts any USD price with up to six decimals to exact micro-USD", () => {
    fc.assert(
      fc.property(fc.integer({ min: 0, max: 1e10 }), (microUsd) => {
        const decimal = `${Math.floor(microUsd / 1e6)}.${String(microUsd % 1e6).padStart(6, "0")}`;
        expect(usdToMicroUsd(Number(decimal))).toBe(microUsd);
      }),
      { numRuns: 1000 },
    );
  });

  it("never displays a balance above what the account holds, and shows whole cents exactly", () => {
    const centsText = (cents: number) =>
      `${cents < 0 ? "-" : ""}$${Math.floor(Math.abs(cents) / 100)}.${String(Math.abs(cents) % 100).padStart(2, "0")}`;
    fc.assert(
      fc.property(fc.integer({ min: -1e12, max: 1e12 }), (microUsd) => {
        const shown = formatBalanceUsd(microUsd);
        // The display is the balance truncated toward zero to whole cents, written exactly.
        const cents = Math.trunc(microUsd / 10_000);
        expect(shown).toBe(cents === 0 ? "$0.00" : centsText(cents));
        expect(Math.abs(cents * 10_000)).toBeLessThanOrEqual(Math.abs(microUsd));
      }),
      { numRuns: 1000 },
    );
  });

  it("never shows a non-zero run cost as free", () => {
    fc.assert(
      fc.property(fc.integer({ min: 1, max: 1e10 }), (microUsd) => {
        const shown = formatCostUsd(microUsd);
        expect(shown).not.toBe("$0.000");
        expect(shown).toMatch(/^(<\$0\.001|\$\d+\.\d{3})$/);
      }),
      { numRuns: 1000 },
    );
  });
});
