import { describe, expect, it } from "vitest";
import {
  runSandboxedAgentScenario,
  SANDBOX_SCENARIOS,
  type SandboxedAgentScenario,
} from "../../../scripts/agent-flow-sandbox";
import { EMPTY_CANVAS } from "../../../scripts/agent-flow-scenarios";
import { POINTER_SCENARIOS } from "../../../scripts/agent-pointer-scenarios";
import type {
  AgentModelAdapter,
  AgentModelCompletion,
  AgentModelToolCall,
} from "../../lib/agent-model/types";

const SCENARIO: SandboxedAgentScenario = {
  name: "two_step",
  prompt: "Update, then move.",
  canvasContext: EMPTY_CANVAS,
  allowedTools: ["update_script", "move_shape"],
  steps: [
    {
      name: "update_script",
      expectedInput: { shapeId: "shape:1", title: "Final" },
      result: { content: "updated", isError: false },
    },
    {
      name: "move_shape",
      expectedInput: { shapeId: "shape:1", x: 20, y: 30 },
      result: { content: "moved", isError: false },
    },
  ],
};

describe("sandboxed Agent flow", () => {
  it("corrects invented progress and fidelity before rendering the failed pack inventory", async () => {
    const scenario = SANDBOX_SCENARIOS.find((s) => s.name === "failed_pack_blocks_descendants")!;
    const inputs: unknown[] = [];
    const result = await runSandboxedAgentScenario(
      createAdapter([[], []], inputs, [
        "<message>The banner and story are still generating. The logo will remain identical.</message>",
        "<message>[Deliverable inventory]</message>",
      ]),
      scenario,
    );
    expect(result.passed).toBe(true);
    expect(result.turns[0]?.protocolViolation).toBe("UNGROUNDED_DELIVERABLE_CLAIM");
    expect(inputs[1]).toEqual({ userMessage: expect.stringContaining("System correction") });
  });
  it.each(POINTER_SCENARIOS)("accepts the expected decision chain: $name", async (scenario) => {
    const adapter = createAdapter([
      ...scenario.steps.map((step, index) => [
        {
          toolCallId: `call-${index}`,
          name: step.name,
          input: {
            ...(step.name === "generate_image" ? { prompt: "Edit the requested image." } : {}),
            ...step.expectedInput,
          },
        },
      ]),
      [],
    ]);
    expect(await runSandboxedAgentScenario(adapter, scenario)).toMatchObject({ passed: true });
  });

  it("allows parallel observation of target and support, and stops on generation dispatch", async () => {
    const scenario = POINTER_SCENARIOS.find((item) => item.name === "pointer_supporting_color")!;
    const extra = scenario.optionalSteps!.find((step) => step.name === "inspect_image")!;
    const adapter = createAdapter([
      [extra, scenario.steps[0]!].map((step, index) => ({
        toolCallId: `inspect-${index}`,
        name: step.name,
        input: step.expectedInput,
      })),
      [
        {
          toolCallId: "generate",
          name: "generate_image",
          input: { prompt: "Recolor B from A.", ...scenario.steps[1]!.expectedInput },
        },
      ],
    ]);
    const result = await runSandboxedAgentScenario(adapter, scenario);
    expect(result).toMatchObject({ passed: true });
    expect(result.turns).toHaveLength(2);
  });

  it("allows inspection before loading the requested effect Skill", async () => {
    const scenario = POINTER_SCENARIOS.find((item) => item.name === "pointer_repeat_effect")!;
    const adapter = createAdapter(
      [1, 0, 2].map((index) => {
        const step = scenario.steps[index]!;
        return [
          {
            toolCallId: `call-${index}`,
            name: step.name,
            input: {
              ...(step.name === "generate_image" ? { prompt: "Anime version of A." } : {}),
              ...step.expectedInput,
            },
          },
        ];
      }),
    );
    expect(await runSandboxedAgentScenario(adapter, scenario)).toMatchObject({ passed: true });
  });

  it.each([
    [
      "wrong subject",
      { referenceIds: ["image-B"] },
      "WRONG_TOOL_INPUT:generate_image.referenceIds",
    ],
    [
      "implicit effect",
      { effectSkillId: "photo-to-anime" },
      "FORBIDDEN_TOOL_INPUT:generate_image.effectSkillId",
    ],
    ["ignored geometry", { width: 1024, height: 1024 }, "WRONG_TOOL_INPUT:generate_image.width"],
  ])("rejects %s even with otherwise valid model output", async (_name, overrides, reason) => {
    const scenario = POINTER_SCENARIOS[0]!;
    const adapter = createAdapter(
      scenario.steps.map((step, index) => [
        {
          toolCallId: `call-${index}`,
          name: step.name,
          input:
            step.name === "generate_image"
              ? { prompt: "Clean the background.", ...step.expectedInput, ...(overrides as object) }
              : step.expectedInput,
        },
      ]),
    );
    const result = await runSandboxedAgentScenario(adapter, scenario);
    expect(result.passed).toBe(false);
    expect(result.failReasons.some((failure) => failure.startsWith(String(reason)))).toBe(true);
  });

  it("consumes exact tool results across dependent turns", async () => {
    const inputs: unknown[] = [];
    const adapter = createAdapter(
      [
        [
          {
            toolCallId: "call-update",
            name: "update_script",
            input: SCENARIO.steps[0].expectedInput,
          },
        ],
        [{ toolCallId: "call-move", name: "move_shape", input: SCENARIO.steps[1].expectedInput }],
        [],
      ],
      inputs,
    );

    const result = await runSandboxedAgentScenario(adapter, SCENARIO);

    expect(result).toMatchObject({ passed: true, failReasons: [] });
    expect(inputs).toEqual([
      {},
      { toolResults: [{ toolCallId: "call-update", content: "updated", isError: false }] },
      { toolResults: [{ toolCallId: "call-move", content: "moved", isError: false }] },
    ]);
  });

  it("fails closed when a later tool targets the wrong shape", async () => {
    const adapter = createAdapter([
      [
        {
          toolCallId: "call-update",
          name: "update_script",
          input: SCENARIO.steps[0].expectedInput,
        },
      ],
      [
        {
          toolCallId: "call-move",
          name: "move_shape",
          input: { ...SCENARIO.steps[1].expectedInput, shapeId: "shape:other" },
        },
      ],
    ]);

    const result = await runSandboxedAgentScenario(adapter, SCENARIO);

    expect(result.passed).toBe(false);
    expect(result.failReasons).toContain(
      "WRONG_TOOL_INPUT:move_shape.shapeId:expected=shape:1:actual=shape:other",
    );
  });

  it("retries two malformed provider turns before executing the tool chain", async () => {
    const inputs: unknown[] = [];
    const adapter = createAdapter(
      [
        [],
        [],
        [
          {
            toolCallId: "call-update",
            name: "update_script",
            input: SCENARIO.steps[0].expectedInput,
          },
        ],
        [{ toolCallId: "call-move", name: "move_shape", input: SCENARIO.steps[1].expectedInput }],
        [],
      ],
      inputs,
      ["<message>Incomplete", "<message>Still incomplete", "", "", "<message>Done.</message>"],
    );

    const result = await runSandboxedAgentScenario(adapter, SCENARIO);

    expect(result.passed).toBe(true);
    expect(result.turns[0].protocolViolation).toBe("MALFORMED_MESSAGE_ENVELOPE");
    expect(result.turns[1].protocolViolation).toBe("MALFORMED_MESSAGE_ENVELOPE");
    expect(inputs[1]).toEqual({
      userMessage: expect.stringContaining("complete <message> envelope"),
    });
  });

  it("accepts read_canvas IDs with or without the shape prefix", async () => {
    const scenario: SandboxedAgentScenario = {
      name: "read_canvas_prefix",
      prompt: "Read the shape.",
      canvasContext: EMPTY_CANVAS,
      allowedTools: ["read_canvas"],
      steps: [
        {
          name: "read_canvas",
          expectedInput: { shapeIds: ["shape:one"] },
          result: { content: "read", isError: false },
        },
      ],
    };
    const adapter = createAdapter([
      [{ toolCallId: "call-read", name: "read_canvas", input: { shapeIds: ["one"] } }],
      [],
    ]);

    expect(await runSandboxedAgentScenario(adapter, scenario)).toMatchObject({
      passed: true,
      failReasons: [],
    });
  });
});

function createAdapter(
  turns: AgentModelToolCall[][],
  inputs: unknown[] = [],
  texts: string[] = [],
): AgentModelAdapter {
  let index = 0;
  return {
    identity: { provider: "sandbox", protocol: "test", model: "fake" },
    createSession: () => ({
      streamTurn(input) {
        inputs.push(input);
        const turnIndex = index++;
        const toolCalls = turns[turnIndex] ?? [];
        return {
          final: async () => completion(toolCalls),
          [Symbol.asyncIterator]: async function* () {
            const text =
              texts[turnIndex] ?? (toolCalls.length === 0 ? "<message>Done.</message>" : "");
            if (text) yield { type: "text_delta" as const, text };
          },
        };
      },
    }),
  };
}

function completion(toolCalls: AgentModelToolCall[]): AgentModelCompletion {
  return {
    finishReason: toolCalls.length > 0 ? "tool_calls" : "stop",
    toolCalls,
    usage: null,
    requestHash: "a".repeat(64),
    timing: { firstChunkMs: 1, totalMs: 2 },
  };
}
