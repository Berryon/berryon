import { CREDIT_RECORD_TYPES } from "@repo/shared";
import { describe, expect, it } from "vitest";
import {
  DEFAULT_HIDDEN_CREDIT_RECORD_TYPES,
  isDefaultVisibleCreditRecordType,
} from "./credit-history-filter";

describe("credit history filtering", () => {
  it("hides daily system records from the default history view", () => {
    expect(DEFAULT_HIDDEN_CREDIT_RECORD_TYPES).toEqual(["daily_grant", "daily_expire"]);
    expect(isDefaultVisibleCreditRecordType("daily_grant")).toBe(false);
    expect(isDefaultVisibleCreditRecordType("daily_expire")).toBe(false);
  });

  it("keeps non-system credit record types visible by default", () => {
    const hiddenTypes = new Set<string>(DEFAULT_HIDDEN_CREDIT_RECORD_TYPES);

    for (const type of CREDIT_RECORD_TYPES) {
      if (hiddenTypes.has(type)) continue;
      expect(isDefaultVisibleCreditRecordType(type)).toBe(true);
    }
  });
});
