import { describe, expect, it } from "vitest";
import type { AgentEvalBasePayload } from "../../../scripts/agent-flow-lark-export";
import {
  AGENT_EVAL_RUNS_TABLE,
  AGENT_SCENARIO_RESULTS_TABLE,
  buildRunRecordBatch,
  buildScenarioRecordBatch,
  normalizeFailReasonsForLark,
  writeAgentEvalBasePayloadToLark,
} from "../../../scripts/agent-flow-lark-writer";

const PAYLOAD: AgentEvalBasePayload = {
  schemaVersion: 2,
  schema: { tables: [] },
  run: {
    runId: "agent-flow-20260605100000-abc1234",
    runTime: "2026-06-05T10:00:00.000Z",
    branch: "codex/agent-runtime-v2",
    commitSha: "abc1234",
    provider: "minimax",
    protocol: "anthropic-messages",
    model: "MiniMax-M2.7",
    baseURL: "https://api.minimaxi.com/anthropic",
    scenarioCount: 1,
    passedCount: 1,
    failedCount: 0,
    slowCount: 0,
    toolOnlyCount: 0,
    anomalyCount: 0,
    status: "pass",
    logFilePath: "logs/agent/test/2026-06-05.jsonl",
    notes: "",
  },
  scenarioResults: [
    {
      runId: "agent-flow-20260605100000-abc1234",
      scenario: "generate_image_request",
      category: "generation",
      expectedTools: ["generate_image"],
      actualTools: ["generate_image"],
      forbidToolUse: false,
      requireMessageWithTool: true,
      passed: true,
      failReasons: ["EXPECTED_TOOL_create_script_NOT_FOUND", "UNEXPECTED_TOOL_USE:create_script"],
      anomalies: [],
      hasMessageTag: true,
      stopReason: "tool_calls",
      ttfcMs: 900,
      totalMs: 2800,
      rawTextPreview: "<message>I will generate an image.</message>",
      inputSummary: "Draw a cat image.",
    },
  ],
};

describe("agent flow Lark Base writer", () => {
  it("builds the run record batch using Lark Base field names", () => {
    expect(buildRunRecordBatch(PAYLOAD)).toEqual({
      fields: [
        "Run ID",
        "Run Time",
        "Branch",
        "Commit SHA",
        "Provider",
        "Protocol",
        "Model",
        "Base URL",
        "Scenario Count",
        "Passed Count",
        "Failed Count",
        "Slow Count",
        "Tool-only Count",
        "Anomaly Count",
        "Status",
        "Log File Path",
        "Notes",
      ],
      rows: [
        [
          "agent-flow-20260605100000-abc1234",
          "2026-06-05 10:00:00",
          "codex/agent-runtime-v2",
          "abc1234",
          "minimax",
          "anthropic-messages",
          "MiniMax-M2.7",
          "https://api.minimaxi.com/anthropic",
          1,
          1,
          0,
          0,
          0,
          0,
          "pass",
          "logs/agent/test/2026-06-05.jsonl",
          "",
        ],
      ],
    });
  });

  it("builds scenario rows linked to the created run record", () => {
    expect(buildScenarioRecordBatch(PAYLOAD, "rec_run_1")).toEqual({
      fields: [
        "Run",
        "Scenario",
        "Category",
        "Expected Tools",
        "Actual Tools",
        "Forbid Tool Use",
        "Require Message With Tool",
        "Passed",
        "Fail Reasons",
        "Anomalies",
        "Has Message Tag",
        "Stop Reason",
        "TTFC ms",
        "Total ms",
        "Raw Text Preview",
        "Input Summary",
      ],
      rows: [
        [
          [{ id: "rec_run_1" }],
          "generate_image_request",
          "generation",
          ["generate_image"],
          ["generate_image"],
          false,
          true,
          true,
          ["EXPECTED_TOOL_NOT_FOUND", "UNEXPECTED_TOOL_USE"],
          [],
          true,
          "tool_calls",
          900,
          2800,
          "<message>I will generate an image.</message>",
          "Draw a cat image.",
        ],
      ],
    });
  });

  it("creates the run first, then writes linked scenario result rows", () => {
    const calls: string[][] = [];
    const result = writeAgentEvalBasePayloadToLark(PAYLOAD, {
      baseToken: "app_test",
      runner: {
        run(args) {
          calls.push(args);
          if (calls.length === 1) return JSON.stringify({ record_id_list: ["rec_run_1"] });
          return JSON.stringify({ record_id_list: ["rec_scenario_1"] });
        },
      },
    });

    expect(result).toEqual({ runRecordId: "rec_run_1", scenarioRecordCount: 1 });
    expect(calls).toHaveLength(2);
    expect(calls[0].slice(0, 8)).toEqual([
      "base",
      "+record-batch-create",
      "--as",
      "user",
      "--base-token",
      "app_test",
      "--table-id",
      AGENT_EVAL_RUNS_TABLE,
    ]);
    expect(calls[1].slice(0, 8)).toEqual([
      "base",
      "+record-batch-create",
      "--as",
      "user",
      "--base-token",
      "app_test",
      "--table-id",
      AGENT_SCENARIO_RESULTS_TABLE,
    ]);
    expect(JSON.parse(calls[1][9]).rows[0][0]).toEqual([{ id: "rec_run_1" }]);
  });

  it("can resume scenario writing from an already-created run record", () => {
    const calls: string[][] = [];
    const result = writeAgentEvalBasePayloadToLark(PAYLOAD, {
      baseToken: "app_test",
      existingRunRecordId: "rec_existing_run",
      runner: {
        run(args) {
          calls.push(args);
          return JSON.stringify({ record_id_list: ["rec_scenario_1"] });
        },
      },
    });

    expect(result).toEqual({ runRecordId: "rec_existing_run", scenarioRecordCount: 1 });
    expect(calls).toHaveLength(1);
    expect(calls[0][7]).toBe(AGENT_SCENARIO_RESULTS_TABLE);
    expect(JSON.parse(calls[0][9]).rows[0][0]).toEqual([{ id: "rec_existing_run" }]);
  });

  it("normalizes dynamic fail reasons into stable Lark select options", () => {
    expect(
      normalizeFailReasonsForLark([
        "EXPECTED_TOOL_create_script_NOT_FOUND",
        "UNEXPECTED_TOOL_USE:create_script",
        "EXPECTED_MESSAGE_WITH_TOOL_NOT_FOUND",
      ]),
    ).toEqual([
      "EXPECTED_TOOL_NOT_FOUND",
      "UNEXPECTED_TOOL_USE",
      "EXPECTED_MESSAGE_WITH_TOOL_NOT_FOUND",
    ]);
  });
});
