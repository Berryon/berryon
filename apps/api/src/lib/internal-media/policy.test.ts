import { describe, expect, it } from "vitest";
import {
  createResultKey,
  DEFAULT_MEDIA_SOURCE_ALLOWLIST,
  isResultKey,
  matchesHostAllowlist,
  parseHostAllowlist,
  sortOutputs,
  validateSourceUrl,
} from "./policy";

describe("internal-media policy", () => {
  it("builds and validates deterministic R2 result and prepared input keys", () => {
    const resultKey = createResultKey("task_1", "attempt-1", 0);
    const inputKey = createResultKey("task_1", "attempt-1", 2, "input");
    expect(resultKey).toBe("generation-results/task_1/attempt-1/0");
    expect(inputKey).toBe("generation-prepared/task_1/attempt-1/2");
    expect(isResultKey(resultKey)).toBe(true);
    expect(isResultKey(`${resultKey}_cover.webp`)).toBe(true);
    expect(isResultKey("../escape/0")).toBe(false);
    expect(() => createResultKey("../bad", "attempt", 0)).toThrow(/invalid task id/);
  });

  it("enforces HTTPS, allowlisted hosts, and blocks literal IPs or credentials", () => {
    const allowlist = parseHostAllowlist(undefined);
    expect(allowlist).toEqual([...DEFAULT_MEDIA_SOURCE_ALLOWLIST]);
    expect(matchesHostAllowlist("v3.fal.media", allowlist)).toBe(true);
    expect(matchesHostAllowlist("evil.example", allowlist)).toBe(false);

    expect(validateSourceUrl("https://cdn.berryon.ai/x.png", allowlist).hostname).toBe(
      "cdn.berryon.ai",
    );
    expect(() => validateSourceUrl("http://cdn.berryon.ai/x.png", allowlist)).toThrow(/https/);
    expect(() => validateSourceUrl("https://user:pass@cdn.berryon.ai/x.png", allowlist)).toThrow(
      /authority/,
    );
    expect(() => validateSourceUrl("https://127.0.0.1/x.png", ["127.0.0.1"])).toThrow(
      /literal host/,
    );
  });

  it("sorts outputs by index and rejects duplicate indexes", () => {
    expect(sortOutputs([{ index: 2 }, { index: 0 }, { index: 1 }]).map((o) => o.index)).toEqual([
      0, 1, 2,
    ]);
    expect(() => sortOutputs([{ index: 1 }, { index: 1 }])).toThrow(/unique/);
  });
});
