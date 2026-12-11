/**
 * Bug class: provider wording used to classify failures, or leaking into user-facing state.
 * Guards: 092e6b12b, 2ccf292a4 (classify by `error.reason`, never by message), 0d174d54e.
 *
 * Property: the Berryon error code is a function of the normalized `reason` alone. The message,
 * extra fields, and reason casing or padding never change it, and any reason outside the
 * documented table, including JavaScript prototype keys, maps to `null`.
 */
import fc from "fast-check";
import { describe, expect, it } from "vitest";
import { ERROR_CODES } from "../schemas/common";
import { getApimartFailureErrorCode, getApimartFailureReason } from "./apimart-task-failure";

const DOCUMENTED_REASONS = [
  "content_policy_violation",
  "invalid_parameter",
  "unsupported_option",
  "invalid_media",
  "media_unreachable",
  "generation_timeout",
  "service_unavailable",
  "delivery_failed",
  "internal_error",
  "unknown_error",
] as const;

const PROTOTYPE_KEYS = Object.getOwnPropertyNames(Object.prototype);
const errorCodes = new Set<string>(Object.values(ERROR_CODES));

const casedPadding = (reason: string) =>
  fc
    .tuple(fc.constantFrom("", " ", "\t", "\n "), fc.constantFrom("", " ", "\n"), fc.boolean())
    .map(([before, after, upper]) => `${before}${upper ? reason.toUpperCase() : reason}${after}`);

const anyReason = fc.oneof(
  fc.constantFrom(...DOCUMENTED_REASONS).chain(casedPadding),
  fc.constantFrom(...PROTOTYPE_KEYS),
  fc.string(),
);

const taskError = (reason: unknown, message: unknown, extra: Record<string, unknown>) => ({
  ...extra,
  code: "task_failed",
  type: "task_failed",
  reason,
  message,
});

describe("APIMart failure classification properties", () => {
  it("returns a documented Berryon error code or null, for any reason", () => {
    fc.assert(
      fc.property(anyReason, (reason) => {
        const code = getApimartFailureErrorCode({ reason });
        expect(code === null || errorCodes.has(code)).toBe(true);
      }),
    );
  });

  it("depends only on the normalized reason, never on the message or other fields", () => {
    fc.assert(
      fc.property(
        anyReason,
        fc.anything(),
        fc.anything(),
        fc.dictionary(fc.string(), fc.anything()),
        (reason, messageA, messageB, extra) => {
          const a = getApimartFailureErrorCode(taskError(reason, messageA, extra));
          const b = getApimartFailureErrorCode(taskError(reason, messageB, {}));
          expect(a).toBe(b);
        },
      ),
    );
  });

  it("ignores casing and surrounding whitespace of a documented reason", () => {
    fc.assert(
      fc.property(
        fc
          .constantFrom(...DOCUMENTED_REASONS)
          .chain((reason) => fc.tuple(fc.constant(reason), casedPadding(reason))),
        ([reason, variant]) => {
          expect(getApimartFailureErrorCode({ reason: variant })).toBe(
            getApimartFailureErrorCode({ reason }),
          );
          expect(getApimartFailureErrorCode({ reason })).not.toBeNull();
        },
      ),
    );
  });

  it("maps every undocumented reason, including prototype keys, to null", () => {
    fc.assert(
      fc.property(anyReason, (reason) => {
        const normalized = getApimartFailureReason({ reason });
        if (normalized && (DOCUMENTED_REASONS as readonly string[]).includes(normalized)) return;
        expect(getApimartFailureErrorCode({ reason })).toBeNull();
      }),
    );
  });

  it("never throws for malformed error payloads", () => {
    fc.assert(
      fc.property(fc.anything(), (error) => {
        const code = getApimartFailureErrorCode(error);
        expect(code === null || errorCodes.has(code)).toBe(true);
      }),
    );
  });
});
