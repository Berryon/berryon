import { describe, expect, it, vi } from "vitest";
import { runAgentFlowScenario } from "../../../scripts/agent-flow-runner";
import { EMPTY_CANVAS } from "../../../scripts/agent-flow-scenarios";
import type { AgentModelAdapter, AgentModelSessionRequest } from "../../lib/agent-model/types";

describe("runAgentFlowScenario", () => {
  it("uses the shared neutral request seam with a non-Anthropic adapter", async () => {
    let capturedRequest: AgentModelSessionRequest | undefined;
    const adapter: AgentModelAdapter = {
      identity: { provider: "test-openai", protocol: "fake-responses", model: "test-model" },
      createSession(request) {
        capturedRequest = request;
        return {
          streamTurn: vi.fn(() => ({
            final: vi.fn(async () => ({
              finishReason: "tool_calls" as const,
              toolCalls: [
                {
                  toolCallId: "call-1",
                  name: "move_shape",
                  input: { shapeId: "shape:1", x: 10, y: 20 },
                },
              ],
              usage: { inputTokens: 10, outputTokens: 4 },
              requestHash: "b".repeat(64),
              timing: { firstChunkMs: 12, totalMs: 24 },
            })),
            [Symbol.asyncIterator]: async function* () {
              yield { type: "text_delta" as const, text: "<message>Moving it.</message>" };
            },
          })),
        };
      },
    };

    const result = await runAgentFlowScenario(adapter, {
      name: "portable_tool_turn",
      canvasContext: {
        shapes: [{ id: "shape:1", type: "image", x: 0, y: 0, w: 100, h: 100 }],
        selectedShapeIds: ["shape:1"],
        viewportBounds: { x: 0, y: 0, w: 1000, h: 800 },
      },
      messages: [
        { role: "user", content: "Where is shape:1?" },
        { role: "assistant", content: "It is on the current canvas." },
        { role: "user", content: "Move shape:1" },
      ],
      expectations: { toolNames: ["move_shape"], requireMessageWithTool: true },
    });

    expect(result.passed).toBe(true);
    expect(result.turns[0]).toMatchObject({
      stopReason: "tool_calls",
      requestHash: "b".repeat(64),
      usage: { inputTokens: 10, outputTokens: 4 },
      toolUseBlocks: [{ name: "move_shape", inputKeys: ["shapeId", "x", "y"] }],
    });
    expect(capturedRequest).toMatchObject({
      system: [{ text: expect.stringContaining("Berryon AI"), cacheHint: "ephemeral" }],
      initialMessages: [
        { role: "user", content: "Where is shape:1?" },
        { role: "assistant", content: "It is on the current canvas." },
        {
          role: "user",
          content: [
            expect.objectContaining({ text: expect.stringContaining("Current Canvas") }),
            { type: "text", text: "[Current user request]\nMove shape:1" },
          ],
        },
      ],
      maxOutputTokens: 8192,
      disableParallelToolCalls: true,
    });
    expect(capturedRequest?.tools).toHaveLength(9);
    expect(capturedRequest?.tools).toContainEqual(
      expect.objectContaining({ name: "inspect_image" }),
    );
    expect(capturedRequest?.tools[0]).not.toHaveProperty("parallelSafe");
    expect(
      capturedRequest?.initialMessages.some(
        (message) => typeof message.content === "string" && message.content.includes("<message>"),
      ),
    ).toBe(false);
  });

  it("fails a selected tool whose input does not satisfy the production Zod schema", async () => {
    let capturedRequest: AgentModelSessionRequest | undefined;
    const adapter: AgentModelAdapter = {
      identity: { provider: "test-openai", protocol: "fake-responses", model: "test-model" },
      createSession: (request) => {
        capturedRequest = request;
        return {
          streamTurn: () => ({
            final: async () => ({
              finishReason: "tool_calls" as const,
              toolCalls: [
                {
                  toolCallId: "call-invalid",
                  name: "generate_image",
                  input: { prompt: "Too many images", numberOfImages: 99 },
                },
              ],
              usage: null,
              requestHash: "c".repeat(64),
              timing: { firstChunkMs: 4, totalMs: 8 },
            }),
            [Symbol.asyncIterator]: async function* () {
              yield { type: "text_delta" as const, text: "<message>Generating it.</message>" };
            },
          }),
        };
      },
    };

    const result = await runAgentFlowScenario(adapter, {
      name: "invalid_tool_input",
      canvasContext: EMPTY_CANVAS,
      messages: [{ role: "user", content: "Generate an image" }],
      expectations: { toolNames: ["generate_image"], requireMessageWithTool: true },
    });

    expect(result.passed).toBe(false);
    expect(result.failReasons).toContain(
      "INVALID_TOOL_INPUT:generate_image:numberOfImages:too_big",
    );
    expect(capturedRequest?.requiredToolName).toBeUndefined();
  });
});
