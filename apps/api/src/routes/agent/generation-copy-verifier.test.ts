import { describe, expect, it, vi } from "vitest";
import type { AgentModelAdapter } from "../../lib/agent-model/types";
import { verifyCopyWithAdapter } from "./generation-copy-verifier";

type ToolCall = { name: string; input: unknown };

function fakeAdapter(toolCalls: ToolCall[]) {
  const createSession = vi.fn((_request: unknown) => ({
    streamTurn: () => ({ final: async () => ({ toolCalls }) }),
  }));
  return { adapter: { createSession } as unknown as AgentModelAdapter, createSession };
}

const items = ["¥28", "秋季限定"];
const sources = ["价格写 ¥28"];

describe("verifyCopyWithAdapter", () => {
  it("sends the lines and evidence as data and returns the parsed verdicts", async () => {
    const results = [
      { index: 0, supported: true, quote: "价格写 ¥28" },
      { index: 1, supported: false, quote: "" },
    ];
    const { adapter, createSession } = fakeAdapter([
      { name: "verify_visible_copy", input: { results } },
    ]);

    const verify = verifyCopyWithAdapter(adapter, new AbortController().signal);
    await expect(verify(items, sources)).resolves.toEqual(results);

    const request = createSession.mock.calls[0]?.[0] as {
      initialMessages: { content: string }[];
      requiredToolName: string;
    };
    expect(request.requiredToolName).toBe("verify_visible_copy");
    expect(JSON.parse(request.initialMessages[0].content)).toEqual({ items, sources });
  });

  it("returns no verdicts when the model skips the verifier tool", async () => {
    const { adapter } = fakeAdapter([]);
    const verify = verifyCopyWithAdapter(adapter, new AbortController().signal);
    await expect(verify(items, sources)).resolves.toEqual([]);
  });

  it("returns no verdicts when the model calls a different tool", async () => {
    const { adapter } = fakeAdapter([{ name: "generate_image", input: {} }]);
    const verify = verifyCopyWithAdapter(adapter, new AbortController().signal);
    await expect(verify(items, sources)).resolves.toEqual([]);
  });

  it("rejects malformed verdicts instead of approving them", async () => {
    const { adapter } = fakeAdapter([
      { name: "verify_visible_copy", input: { results: [{ index: 0, supported: "yes" }] } },
    ]);
    const verify = verifyCopyWithAdapter(adapter, new AbortController().signal);
    await expect(verify(items, sources)).rejects.toThrow();
  });
});
