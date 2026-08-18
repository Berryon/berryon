import { describe, expect, it } from "vitest";
import {
  type GenerationCutoverCounts,
  type GenerationCutoverSnapshot,
  evaluateGenerationCutover,
} from "./generation-cutover-audit";

function zeroCounts(overrides: Partial<GenerationCutoverCounts> = {}): GenerationCutoverCounts {
  return {
    workflowTasks: 100,
    legacyTasks: 0,
    activeLegacyTasks: 0,
    pendingOutbox: 0,
    stalePendingOutbox: 0,
    deadOutbox: 0,
    unsettledTerminalTasks: 0,
    submissionUnknownAttempts: 0,
    overdueAttempts: 0,
    expiredLaneLeases: 0,
    inconsistentWorkflowPhases: 0,
    workflowTasksMissingOutbox: 0,
    succeededTasksMissingResults: 0,
    missingResultAssets: 0,
    duplicateResultAssets: 0,
    duplicateProviderRequestIds: 0,
    duplicateCreditEffects: 0,
    activePaymentNotifications: 0,
    failedPaymentNotifications: 0,
    ...overrides,
  };
}

function snapshot(
  counts: Partial<GenerationCutoverCounts> = {},
  windowHours = 7 * 24,
  observedCapabilityKeys: string[] = ["generate:fal:nano-banana-2"],
): GenerationCutoverSnapshot {
  return {
    generatedAt: "2026-08-18T12:00:00.000Z",
    windowStart: "2026-08-11T12:00:00.000Z",
    windowHours,
    counts: zeroCounts(counts),
    observedCapabilityKeys,
  };
}

describe("generation cutover audit", () => {
  it("passes automated canary checks while retaining explicit external evidence", () => {
    const result = evaluateGenerationCutover(snapshot(), {
      mode: "canary",
      minWorkflowTasks: 100,
      requiredCapabilityKeys: ["generate:fal:nano-banana-2"],
    });

    expect(result.automatedChecksPassed).toBe(true);
    expect(result.blockers).toEqual([]);
    expect(result.manualEvidenceRequired).toContain(
      "Cloudflare Workflow history for dispatch, wait/resume, and replay/redeploy recovery",
    );
  });

  it("reports every common duplicate, settlement, dispatch, and recovery blocker", () => {
    const result = evaluateGenerationCutover(
      snapshot({
        stalePendingOutbox: 2,
        unsettledTerminalTasks: 3,
        submissionUnknownAttempts: 1,
        missingResultAssets: 4,
        duplicateProviderRequestIds: 2,
        duplicateCreditEffects: 1,
      }),
      { mode: "canary", minWorkflowTasks: 1, requiredCapabilityKeys: [] },
    );

    expect(result.automatedChecksPassed).toBe(false);
    expect(result.blockers.map((blocker) => blocker.code)).toEqual([
      "STALE_PENDING_OUTBOX",
      "UNSETTLED_TERMINAL_TASKS",
      "SUBMISSION_UNKNOWN_ATTEMPTS",
      "MISSING_RESULT_ASSETS",
      "DUPLICATE_PROVIDER_REQUEST_IDS",
      "DUPLICATE_CREDIT_EFFECTS",
    ]);
  });

  it("keeps normal in-flight rows visible without treating them as stale", () => {
    const result = evaluateGenerationCutover(snapshot({ pendingOutbox: 2 }), {
      mode: "canary",
      minWorkflowTasks: 1,
      requiredCapabilityKeys: ["generate:fal:nano-banana-2"],
    });

    expect(result.automatedChecksPassed).toBe(true);
  });

  it("enforces deletion-only legacy, payment, sample, and seven-day gates", () => {
    const result = evaluateGenerationCutover(
      snapshot(
        {
          workflowTasks: 7,
          legacyTasks: 3,
          activeLegacyTasks: 1,
          activePaymentNotifications: 2,
          failedPaymentNotifications: 1,
        },
        24,
      ),
      {
        mode: "deletion",
        minWorkflowTasks: 100,
        requiredCapabilityKeys: ["generate:fal:nano-banana-2"],
      },
    );

    expect(result.blockers.map((blocker) => blocker.code)).toEqual([
      "INSUFFICIENT_WORKFLOW_SAMPLE",
      "ROLLBACK_WINDOW_TOO_SHORT",
      "LEGACY_TASKS_IN_WINDOW",
      "ACTIVE_LEGACY_TASKS",
      "ACTIVE_PAYMENT_NOTIFICATIONS",
      "FAILED_PAYMENT_NOTIFICATIONS",
    ]);
  });

  it("fails when a registered capability has no Workflow evidence", () => {
    const result = evaluateGenerationCutover(snapshot({}, 24, ["generate:fal:nano-banana-2"]), {
      mode: "canary",
      minWorkflowTasks: 1,
      requiredCapabilityKeys: ["generate:fal:nano-banana-2", "video_generate:apimart:happy-horse"],
    });

    expect(result.blockers).toContainEqual({
      code: "MISSING_CAPABILITY_COVERAGE",
      count: 1,
      message: "One or more registered Workflow capabilities have no task in the evidence window.",
    });
    expect(result.missingCapabilityKeys).toEqual(["video_generate:apimart:happy-horse"]);
  });
});
