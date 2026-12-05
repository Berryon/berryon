import { describe, expect, it, vi } from "vitest";
import { AgentTextStreamParser } from "./stream-turn-parser";

describe("AgentTextStreamParser", () => {
  it("streams message text when XML tags are split across chunks", async () => {
    const writeSSE = vi.fn();
    const parser = new AgentTextStreamParser({ writeSSE });

    await parser.push("<mes");
    await parser.push("sage>Hello");
    await parser.push(" world</mess");
    await parser.push("age>");

    expect(await parser.finish()).toEqual({
      rawText: "<message>Hello world</message>",
      messageTexts: ["Hello world"],
      hasMessageTag: true,
    });
    expect(writeSSE.mock.calls.map(([event]) => event)).toEqual([
      { event: "text_segment_start", data: "{}" },
      { event: "message_delta", data: JSON.stringify({ text: "Hello" }) },
      { event: "message_delta", data: JSON.stringify({ text: " world" }) },
      { event: "text_segment_end", data: "{}" },
    ]);
  });

  it("emits a clean fallback when the provider omits message tags", async () => {
    const writeSSE = vi.fn();
    const parser = new AgentTextStreamParser({ writeSSE });

    await parser.push("<draft>ignore markup</draft> Plain answer");

    expect(await parser.finish()).toEqual({
      rawText: "<draft>ignore markup</draft> Plain answer",
      messageTexts: ["ignore markup Plain answer"],
      hasMessageTag: false,
    });
    expect(writeSSE.mock.calls.map(([event]) => event.event)).toEqual([
      "text_segment_start",
      "message_delta",
      "text_segment_end",
    ]);
  });

  it("keeps provider text outside a valid message envelope", async () => {
    const writeSSE = vi.fn();
    const parser = new AgentTextStreamParser({ writeSSE });

    await parser.push("<message>First.</message> Second.");

    expect(await parser.finish()).toEqual({
      rawText: "<message>First.</message> Second.",
      messageTexts: ["First.", "Second."],
      hasMessageTag: true,
    });
    expect(writeSSE).toHaveBeenLastCalledWith({
      event: "message_delta",
      data: JSON.stringify({ text: "Second." }),
    });
  });
});
