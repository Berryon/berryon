import { describe, expect, it } from "vitest";
import { parseGenerationCutoverAuditArguments } from "./generation-cutover-audit";

const NOW = new Date("2026-08-18T12:00:00.000Z");

describe("generation cutover audit arguments", () => {
  it("defaults canary reports to 24 hours and one Workflow task", () => {
    expect(parseGenerationCutoverAuditArguments([], NOW)).toEqual({
      mode: "canary",
      windowStart: new Date("2026-08-17T12:00:00.000Z"),
      minWorkflowTasks: 1,
    });
  });

  it("defaults deletion reports to seven days and 100 Workflow tasks", () => {
    expect(parseGenerationCutoverAuditArguments(["--mode", "deletion"], NOW)).toEqual({
      mode: "deletion",
      windowStart: new Date("2026-08-11T12:00:00.000Z"),
      minWorkflowTasks: 100,
    });
  });

  it("accepts explicit ISO windows and sample sizes", () => {
    expect(
      parseGenerationCutoverAuditArguments(
        [
          "--mode=canary",
          "--since=2026-08-01T00:00:00.000Z",
          "--min-workflow=25",
          "--window-hours=12",
        ],
        NOW,
      ),
    ).toEqual({
      mode: "canary",
      windowStart: new Date("2026-08-01T00:00:00.000Z"),
      minWorkflowTasks: 25,
    });
  });

  it("rejects invalid modes, windows, and sample sizes", () => {
    expect(() => parseGenerationCutoverAuditArguments(["--mode", "delete"], NOW)).toThrow(
      "--mode must be canary or deletion",
    );
    expect(() =>
      parseGenerationCutoverAuditArguments(["--since", "2026-08-19T00:00:00.000Z"], NOW),
    ).toThrow("--since must be a valid ISO timestamp");
    expect(() => parseGenerationCutoverAuditArguments(["--min-workflow", "0"], NOW)).toThrow(
      "--min-workflow must be a positive integer",
    );
  });
});
