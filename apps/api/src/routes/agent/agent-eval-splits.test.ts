import { describe, expect, it } from "vitest";
import {
  HOLDOUT_SCENARIOS,
  parseRepeats,
  parseSplit,
  selectSplit,
  summarizeRepeats,
} from "../../../scripts/agent-eval-splits";
import { SCENARIOS } from "../../../scripts/agent-flow-scenarios";

describe("agent eval splits", () => {
  it("names only existing scenarios and keeps about a third held out", () => {
    const names = new Set(SCENARIOS.map((scenario) => scenario.name));
    for (const name of HOLDOUT_SCENARIOS) expect(names.has(name), name).toBe(true);
    const holdout = selectSplit(SCENARIOS, "holdout").length;
    expect(holdout / SCENARIOS.length).toBeGreaterThanOrEqual(0.25);
    expect(selectSplit(SCENARIOS, "tune").length + holdout).toBe(SCENARIOS.length);
  });

  it("parses split and repeat settings strictly", () => {
    expect(parseSplit(undefined)).toBe("all");
    expect(parseSplit("holdout")).toBe("holdout");
    expect(() => parseSplit("test")).toThrow(/AGENT_EVAL_SPLIT/);
    expect(parseRepeats(undefined)).toBe(1);
    expect(parseRepeats("5")).toBe(5);
    expect(() => parseRepeats("0")).toThrow(/AGENT_EVAL_REPEATS/);
    expect(() => parseRepeats("1.5")).toThrow(/AGENT_EVAL_REPEATS/);
  });

  it("reports pass rate, repeat spread, and flaky scenarios", () => {
    const summary = summarizeRepeats([
      { scenario: "a", repeat: 1, passed: true },
      { scenario: "b", repeat: 1, passed: true },
      { scenario: "a", repeat: 2, passed: true },
      { scenario: "b", repeat: 2, passed: false },
    ]);
    expect(summary.repeats).toBe(2);
    expect(summary.passRate).toBe(0.75);
    expect(summary.repeatRange).toEqual([0.5, 1]);
    expect(summary.flaky).toEqual(["b"]);
    expect(summary.perScenario.b).toEqual({ passed: 1, runs: 2 });
  });
});
