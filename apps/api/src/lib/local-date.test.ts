import { describe, expect, it } from "vitest";
import { formatLocalDate, isValidTimezone } from "./local-date";

describe("formatLocalDate", () => {
  it("returns YYYY-MM-DD in Asia/Shanghai", () => {
    // 2026-04-22 16:00 UTC = 2026-04-23 00:00 CST
    const d = new Date("2026-04-22T16:00:00Z");
    expect(formatLocalDate(d, "Asia/Shanghai")).toBe("2026-04-23");
  });

  it("returns YYYY-MM-DD in UTC", () => {
    const d = new Date("2026-04-22T23:59:59Z");
    expect(formatLocalDate(d, "UTC")).toBe("2026-04-22");
  });

  it("returns YYYY-MM-DD in America/Los_Angeles", () => {
    // 2026-04-23 05:00 UTC = 2026-04-22 22:00 PDT
    const d = new Date("2026-04-23T05:00:00Z");
    expect(formatLocalDate(d, "America/Los_Angeles")).toBe("2026-04-22");
  });

  it("pads single-digit month/day", () => {
    const d = new Date("2026-01-05T12:00:00Z");
    expect(formatLocalDate(d, "UTC")).toBe("2026-01-05");
  });

  it("throws on invalid timezone", () => {
    const d = new Date("2026-04-22T00:00:00Z");
    expect(() => formatLocalDate(d, "Not/AZone")).toThrow();
  });
});

describe("isValidTimezone", () => {
  it("accepts IANA timezones", () => {
    expect(isValidTimezone("UTC")).toBe(true);
    expect(isValidTimezone("Asia/Shanghai")).toBe(true);
    expect(isValidTimezone("America/New_York")).toBe(true);
  });

  it("rejects invalid strings", () => {
    expect(isValidTimezone("Not/AZone")).toBe(false);
    expect(isValidTimezone("")).toBe(false);
  });
});
