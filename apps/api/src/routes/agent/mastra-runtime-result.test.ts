import { describe, expect, it } from "vitest";
import {
  recordNativeSkillResults,
  type ToolRecord,
  toMastraMessages,
} from "./mastra-runtime-result";
import { buildTurnAnomalies } from "./turn-anomalies";

describe("Mastra runtime result", () => {
  it("retains native Skill results and errors by call ID without duplicating business records", () => {
    const records: ToolRecord[] = [];
    const iteration = {
      iteration: 1,
      text: "",
      isFinal: false,
      finishReason: "tool-calls",
      runId: "run",
      agentId: "agent",
      agentName: "Agent",
      messages: [],
      toolCalls: [
        { id: "load", name: "skill", args: { name: "photo-to-crayon" } },
        {
          id: "read",
          name: "skill_read",
          args: { skillName: "photo-to-crayon", path: "missing.md" },
        },
      ],
      toolResults: [
        { id: "load", name: "skill", result: "full instructions" },
        { id: "read", name: "skill_read", result: null, error: new Error("Missing file") },
      ],
    };
    recordNativeSkillResults(iteration, records);
    recordNativeSkillResults(iteration, records);
    expect(records).toHaveLength(2);
    expect(records[0]).toMatchObject({
      tool: { toolUseId: "load" },
      resultText: "full instructions",
      status: { status: "success", costsCredits: false },
    });
    expect(records[1]).toMatchObject({
      tool: { toolUseId: "read" },
      status: { status: "error", error: "Missing file" },
    });
  });

  it("preserves visual inputs for either model provider", () => {
    expect(
      toMastraMessages([
        {
          role: "user",
          content: [
            { type: "text", text: "Inspect this reference." },
            { type: "image", url: "https://example.com/reference.png" },
          ],
        },
      ]),
    ).toEqual([
      {
        role: "user",
        content: [
          { type: "text", text: "Inspect this reference." },
          { type: "image", image: new URL("https://example.com/reference.png") },
        ],
      },
    ]);
  });

  it("does not misclassify a processor retry as a provider empty response", () => {
    expect(
      buildTurnAnomalies({
        rawText: "",
        stopReason: "other",
        hasMessageTag: false,
        messageEnvelopeRequired: false,
        toolUseBlocks: [],
        ttfcMs: null,
        processorRetry: true,
      }),
    ).toEqual(["PROCESSOR_RETRY"]);
  });
});
