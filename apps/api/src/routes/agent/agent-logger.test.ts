import { join } from "node:path";
import type { AgentRunTerminalStatus } from "@repo/shared";
import { describe, expect, expectTypeOf, it } from "vitest";
import {
  type AgentRunSessionLog,
  type AgentSessionLogEvent,
  buildSessionLogEvents,
  createTurnLog,
  getSessionLogFilePath,
  shouldWriteSessionLog,
} from "./agent-logger";

describe("agent logger", () => {
  it("keeps finished session and event statuses terminal", () => {
    type RunFinishedEvent = Extract<AgentSessionLogEvent, { type: "agent_run_finished" }>;

    expectTypeOf<AgentRunSessionLog["status"]>().toEqualTypeOf<AgentRunTerminalStatus>();
    expectTypeOf<RunFinishedEvent["status"]>().toEqualTypeOf<AgentRunTerminalStatus>();
  });

  describe("shouldWriteSessionLog", () => {
    it("enables local session logs in explicit development environments", () => {
      expect(shouldWriteSessionLog("development")).toBe(true);
    });

    it("disables local session logs when NODE_ENV is absent", () => {
      const previousNodeEnv = process.env.NODE_ENV;
      Reflect.deleteProperty(process.env, "NODE_ENV");

      try {
        expect(shouldWriteSessionLog()).toBe(false);
      } finally {
        if (previousNodeEnv === undefined) {
          Reflect.deleteProperty(process.env, "NODE_ENV");
        } else {
          process.env.NODE_ENV = previousNodeEnv;
        }
      }
    });

    it.each(["production", "test", "staging", "dev", ""])(
      "disables local session logs when NODE_ENV is %s",
      (nodeEnv) => {
        expect(shouldWriteSessionLog(nodeEnv)).toBe(false);
      },
    );
  });

  it("flags tool-only provider turns that omit message text", () => {
    const log = createTurnLog("session-1", 0, {
      model: "MiniMax-M2.7",
      systemPromptChars: 1000,
      messageCount: 1,
      toolCount: 9,
      rawText: "",
      stopReason: "tool_calls",
      ttfcMs: 800,
      totalMs: 1800,
      hasMessageTag: false,
      toolUseBlocks: [{ name: "generate_image", inputKeys: ["prompt"] }],
      toolStatuses: [
        {
          name: "generate_image",
          status: "pending",
          taskId: "task-1",
          hasGenerationTask: true,
        },
      ],
      shouldContinue: true,
    });

    expect(log.anomalies).toContain("TOOL_USE_WITHOUT_MESSAGE");
  });

  it("builds append-only typed events for one session run", () => {
    const turn = createTurnLog("project-1", 0, {
      model: "MiniMax-M2.7",
      systemPromptChars: 1000,
      messageCount: 1,
      toolCount: 9,
      rawText: "<message>I will generate an image.</message>",
      stopReason: "tool_calls",
      ttfcMs: 800,
      totalMs: 1800,
      hasMessageTag: true,
      toolUseBlocks: [{ name: "generate_image", inputKeys: ["prompt"] }],
      toolStatuses: [
        {
          name: "generate_image",
          status: "pending",
          taskId: "task-1",
          hasGenerationTask: true,
        },
      ],
      shouldContinue: false,
    });

    const events = buildSessionLogEvents(
      {
        sessionId: "project-1",
        projectId: "project-1",
        userId: "user-1",
        runId: "run-1",
        userMessageId: "message-1",
        startedAt: "2026-06-12T06:00:00.000Z",
        finishedAt: "2026-06-12T06:00:02.000Z",
        userMessage: "Generate a Xinjiang landscape image",
        model: "MiniMax-M2.7",
        status: "completed",
        totalTurns: 1,
        totalDurationMs: 1234.56,
        finalMessageTexts: ["I will generate an image."],
        turns: [turn],
      },
      { includeSessionStarted: true },
    );

    expect(events.map((event) => event.type)).toEqual([
      "session_started",
      "user_message",
      "agent_run_started",
      "llm_turn",
      "assistant_message",
      "agent_run_finished",
    ]);
    expect(events[1]).toMatchObject({
      type: "user_message",
      sessionId: "project-1",
      runId: "run-1",
      messageId: "message-1",
      text: "Generate a Xinjiang landscape image",
    });
    expect(events[3]).toMatchObject({
      type: "llm_turn",
      sessionId: "project-1",
      runId: "run-1",
      turn: {
        turnIndex: 0,
        toolStatuses: [
          {
            name: "generate_image",
            status: "pending",
            taskId: "task-1",
            hasGenerationTask: true,
          },
        ],
      },
    });
    expect(events[5]).toMatchObject({
      type: "agent_run_finished",
      status: "completed",
      totalDurationMs: 1235,
      finalMessageTextCount: 1,
    });
  });

  it("uses a stable session jsonl file per project", () => {
    const path = getSessionLogFilePath("project/one");
    expect(path.endsWith(join("logs", "agent", "project_one", "session.jsonl"))).toBe(true);
  });
});
