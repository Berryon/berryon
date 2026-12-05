import { describe, expect, it } from "vitest";
import {
  buildAgentEvalBasePayload,
  selectLatestAgentFlowRun,
} from "../../../scripts/agent-flow-lark-export";
import type { TestScenario } from "../../../scripts/agent-flow-scenarios";

const SCENARIOS: TestScenario[] = [
  {
    name: "design_direction_only_no_tool",
    canvasContext: {
      shapes: [],
      selectedShapeIds: [],
      viewportBounds: { x: 0, y: 0, w: 100, h: 100 },
    },
    messages: [{ role: "user", content: "Compare visual directions first." }],
    expectations: { hasMessageTag: true, forbidToolUse: true },
  },
  {
    name: "premium_brand_image_generation",
    canvasContext: {
      shapes: [],
      selectedShapeIds: [],
      viewportBounds: { x: 0, y: 0, w: 100, h: 100 },
    },
    messages: [{ role: "user", content: "Generate a square sunscreen hero image." }],
    expectations: { toolNames: ["generate_image"], requireMessageWithTool: true },
  },
];

describe("agent flow Lark Base export payload", () => {
  it("normalizes scenario JSONL logs into one run row and scenario result rows", () => {
    const payload = buildAgentEvalBasePayload({
      logs: [
        {
          scenario: "design_direction_only_no_tool",
          timestamp: "2026-06-05T10:00:00.000Z",
          provider: "minimax",
          protocol: "anthropic-messages",
          model: "MiniMax-M2.7",
          baseURL: "https://api.minimaxi.com/anthropic",
          totalTurns: 1,
          totalDurationMs: 1400,
          turns: [
            {
              turnIndex: 0,
              rawText: "<message>Here are three directions.</message>",
              stopReason: "stop",
              ttfcMs: 650,
              totalMs: 1400,
              hasMessageTag: true,
              toolUseBlocks: [],
              anomalies: [],
            },
          ],
          passed: true,
          failReasons: [],
        },
        {
          scenario: "premium_brand_image_generation",
          timestamp: "2026-06-05T10:00:03.000Z",
          provider: "minimax",
          protocol: "anthropic-messages",
          model: "MiniMax-M2.7",
          baseURL: "https://api.minimaxi.com/anthropic",
          totalTurns: 1,
          totalDurationMs: 6200,
          turns: [
            {
              turnIndex: 0,
              rawText: "",
              stopReason: "tool_calls",
              ttfcMs: 5100,
              totalMs: 6200,
              hasMessageTag: false,
              toolUseBlocks: [{ name: "generate_image", inputKeys: ["prompt", "aspectRatio"] }],
              anomalies: ["TOOL_USE_WITHOUT_MESSAGE", "SLOW_TTFC"],
            },
          ],
          passed: false,
          failReasons: ["EXPECTED_MESSAGE_WITH_TOOL_NOT_FOUND"],
        },
      ],
      scenarios: SCENARIOS,
      logFilePath: "logs/agent/test/2026-06-05.jsonl",
      branch: "codex/agent-runtime-v2",
      commitSha: "61b9d9a",
      runId: "agent-flow-20260605-100000-61b9d9a",
      runTime: "2026-06-05T10:00:00.000Z",
    });

    expect(payload.run).toMatchObject({
      runId: "agent-flow-20260605-100000-61b9d9a",
      runTime: "2026-06-05T10:00:00.000Z",
      branch: "codex/agent-runtime-v2",
      commitSha: "61b9d9a",
      provider: "minimax",
      protocol: "anthropic-messages",
      model: "MiniMax-M2.7",
      baseURL: "https://api.minimaxi.com/anthropic",
      scenarioCount: 2,
      passedCount: 1,
      failedCount: 1,
      slowCount: 1,
      toolOnlyCount: 1,
      status: "fail",
      logFilePath: "logs/agent/test/2026-06-05.jsonl",
    });
    expect(payload.scenarioResults).toEqual([
      expect.objectContaining({
        runId: "agent-flow-20260605-100000-61b9d9a",
        scenario: "design_direction_only_no_tool",
        category: "chat_only",
        expectedTools: [],
        actualTools: [],
        forbidToolUse: true,
        requireMessageWithTool: false,
        passed: true,
        hasMessageTag: true,
        stopReason: "stop",
        ttfcMs: 650,
        totalMs: 1400,
      }),
      expect.objectContaining({
        scenario: "premium_brand_image_generation",
        category: "generation",
        expectedTools: ["generate_image"],
        actualTools: ["generate_image"],
        requireMessageWithTool: true,
        passed: false,
        anomalies: ["TOOL_USE_WITHOUT_MESSAGE", "SLOW_TTFC"],
        failReasons: ["EXPECTED_MESSAGE_WITH_TOOL_NOT_FOUND"],
        hasMessageTag: false,
        stopReason: "tool_calls",
      }),
    ]);
    expect(payload.schema.tables.map((table) => table.name)).toEqual([
      "Agent Eval Runs",
      "Agent Scenario Results",
    ]);
  });

  it("selects only the latest complete scenario batch from an appended daily log", () => {
    const logs = [
      buildLog("design_direction_only_no_tool", "2026-06-05T09:00:00.000Z", false),
      buildLog("premium_brand_image_generation", "2026-06-05T09:00:03.000Z", false),
      buildLog("design_direction_only_no_tool", "2026-06-05T10:00:00.000Z", true),
      buildLog("premium_brand_image_generation", "2026-06-05T10:00:03.000Z", true),
    ];

    const latestRun = selectLatestAgentFlowRun(logs, SCENARIOS);

    expect(latestRun.map((log) => log.timestamp)).toEqual([
      "2026-06-05T10:00:00.000Z",
      "2026-06-05T10:00:03.000Z",
    ]);
    expect(latestRun.every((log) => log.passed)).toBe(true);
  });

  it("prefers explicit run ids over scenario-count inference", () => {
    const logs = [
      buildLog("design_direction_only_no_tool", "2026-06-05T09:00:00.000Z", false, {
        runId: "agent-flow-old",
        runStartedAt: "2026-06-05T09:00:00.000Z",
      }),
      buildLog("premium_brand_image_generation", "2026-06-05T09:00:03.000Z", false, {
        runId: "agent-flow-old",
        runStartedAt: "2026-06-05T09:00:00.000Z",
      }),
      buildLog("design_direction_only_no_tool", "2026-06-05T10:00:00.000Z", true, {
        runId: "agent-flow-new",
        runStartedAt: "2026-06-05T10:00:00.000Z",
      }),
      buildLog("premium_brand_image_generation", "2026-06-05T10:00:03.000Z", true, {
        runId: "agent-flow-new",
        runStartedAt: "2026-06-05T10:00:00.000Z",
      }),
    ];

    const latestRun = selectLatestAgentFlowRun(logs, []);

    expect(latestRun.map((log) => log.scenario)).toEqual([
      "design_direction_only_no_tool",
      "premium_brand_image_generation",
    ]);
    expect(latestRun.every((log) => log.runId === "agent-flow-new")).toBe(true);
  });

  it("refuses to select an incomplete explicit run", () => {
    const logs = [
      buildLog("design_direction_only_no_tool", "2026-06-05T10:00:00.000Z", true, {
        runId: "agent-flow-interrupted",
        runStartedAt: "2026-06-05T10:00:00.000Z",
      }),
    ];

    const selected = selectLatestAgentFlowRun(logs, SCENARIOS);

    expect(selected).toEqual([]);
    expect(() =>
      buildAgentEvalBasePayload({
        logs: selected,
        scenarios: SCENARIOS,
        logFilePath: "logs/agent/test/2026-06-05.jsonl",
        branch: "codex/agent-runtime-v2",
        commitSha: "abc1234",
      }),
    ).toThrow("complete Agent Eval scenario batch");
  });

  it("refuses to select an incomplete legacy batch", () => {
    const logs = [buildLog("design_direction_only_no_tool", "2026-06-05T10:00:00.000Z", true)];

    expect(selectLatestAgentFlowRun(logs, SCENARIOS)).toEqual([]);
  });

  it("uses run metadata stored in scenario logs when building the Base payload", () => {
    const payload = buildAgentEvalBasePayload({
      logs: [
        buildLog("design_direction_only_no_tool", "2026-06-05T10:00:00.000Z", true, {
          runId: "agent-flow-logged",
          runStartedAt: "2026-06-05T09:59:59.000Z",
          branch: "codex/agent-runtime-v2",
          commitSha: "abc1234",
        }),
      ],
      scenarios: SCENARIOS.slice(0, 1),
      logFilePath: "logs/agent/test/2026-06-05.jsonl",
      branch: "ignored-branch",
      commitSha: "ignored-sha",
    });

    expect(payload.run).toMatchObject({
      runId: "agent-flow-logged",
      runTime: "2026-06-05T09:59:59.000Z",
      branch: "codex/agent-runtime-v2",
      commitSha: "abc1234",
    });
    expect(payload.scenarioResults[0]).toMatchObject({ runId: "agent-flow-logged" });
  });
});

function buildLog(
  scenario: string,
  timestamp: string,
  passed: boolean,
  runMetadata: {
    runId?: string;
    runStartedAt?: string;
    branch?: string;
    commitSha?: string;
  } = {},
) {
  return {
    ...runMetadata,
    scenario,
    timestamp,
    provider: "minimax",
    protocol: "anthropic-messages",
    model: "MiniMax-M2.7",
    baseURL: "https://api.minimaxi.com/anthropic",
    totalTurns: 1,
    totalDurationMs: 1000,
    turns: [
      {
        turnIndex: 0,
        rawText: "<message>OK</message>",
        stopReason: "stop",
        ttfcMs: 500,
        totalMs: 1000,
        hasMessageTag: true,
        toolUseBlocks: [],
        anomalies: [],
      },
    ],
    passed,
    failReasons: passed ? [] : ["OLDER_FAILURE"],
  };
}
