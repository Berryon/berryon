import fc from "fast-check";
import { describe, expect, it, vi } from "vitest";
import { createLiveDraft, draftBoundary, MESSAGE_DRAFT_EVENT } from "./live-draft";
import { renderFinalText } from "./mastra-runtime-result";
import { containsInternalCanvasMetadata } from "./protocol-guard";
import type { AgentResponseLanguage } from "./response-language";

vi.mock("../../db", () => ({ db: {} }));

const LONG =
  "One soft window light keeps the bottle calm and lets the glaze carry the whole frame. " +
  "The wall stays matte so the eye settles on the rim first, then moves to the headline above it.";
const boundary = { internalShapeIds: ["shape:q7Zk29fLmXa1"] };

function setup(
  options: {
    eligible?: () => boolean;
    language?: AgentResponseLanguage;
    publish?: (text: string) => Promise<boolean>;
  } = {},
) {
  const states: string[] = [];
  const published: string[] = [];
  let shown = "";
  let clock = 0;
  const draft = createLiveDraft({
    stream: {
      writeSSE: async ({ event, data }) => {
        expect(event).toBe(MESSAGE_DRAFT_EVENT);
        const update = JSON.parse(data) as { reset?: boolean; text?: string };
        shown = (update.reset ? "" : shown) + (update.text ?? "");
        states.push(shown);
      },
    },
    isEligible: options.eligible ?? (() => true),
    getBoundary: () => boundary,
    getResponseLanguage: () => options.language,
    publish:
      options.publish ??
      (async (text) => {
        published.push(text);
        return true;
      }),
    now: () => clock,
  });
  const step = async (chunks: string[], reason = "stop") => {
    await draft.handle({ type: "step-start" });
    for (const text of chunks) {
      clock += 1_000;
      await draft.handle({ type: "text-delta", payload: { text } });
      await new Promise((resolve) => setImmediate(resolve));
    }
    await draft.handle({ type: "step-finish", payload: { stepResult: { reason } } });
  };
  return { draft, step, states, published, shown: () => shown };
}

const finalText = async (raw: string) =>
  (await renderFinalText(raw, boundary)).events
    .filter(({ event }) => event === "message_delta")
    .map(({ data }) => (JSON.parse(data) as { text: string }).text)
    .join("");

const INTERNALS = /message>|<|\[Generation|\[Verified|q7Zk29|primaryArtifact|generationTaskId/i;

describe("createLiveDraft", () => {
  it("shows complete lines while the model writes, as a prefix of the final text", async () => {
    const raw = `<message>${LONG}\n\n- **Light**: one window\n- **Type**: narrow serif, unfin`;
    const { step, states, shown } = setup();
    await step(raw.match(/[\s\S]{1,4}/g)!);

    expect(states.length).toBeGreaterThan(1);
    expect(shown()).toBe(`${LONG}\n\n- **Light**: one window`);
    expect(await finalText(`${raw}ished</message>`)).toContain(shown());
  });

  it("does not show the short sentence that usually precedes a tool call", async () => {
    const { step, states } = setup();
    await step(["<message>I'll read the canvas first, then generate it.\n\n</message>"]);
    expect(states).toEqual([]);
  });

  it("emits nothing for an ineligible step, even if it becomes eligible later", async () => {
    let eligible = false;
    const { draft, states } = setup({ eligible: () => eligible });
    await draft.handle({ type: "step-start" });
    eligible = true;
    await draft.handle({ type: "text-delta", payload: { text: `${LONG}\n` } });
    expect(states).toEqual([]);
  });

  it.each(["tool-call-suspended", "tripwire", "abort", "error", "a-chunk-type-added-later"])(
    "drops the draft on %s and stays silent for the rest of the step",
    async (type) => {
      const { draft, shown, states } = setup();
      await draft.handle({ type: "step-start" });
      await draft.handle({ type: "text-delta", payload: { text: `${LONG}\n` } });
      expect(shown()).toBe(LONG);
      await draft.handle({ type });
      await draft.handle({ type: "text-delta", payload: { text: `${LONG}\n` } });
      expect(shown()).toBe("");
      expect(states).toHaveLength(2);
    },
  );

  const textThenTool = async (draft: ReturnType<typeof setup>["draft"]) => {
    await draft.handle({ type: "step-start" });
    await draft.handle({ type: "text-delta", payload: { text: `${LONG}\nLast wo` } });
    await draft.handle({ type: "tool-call-input-streaming-start" });
    await draft.handle({ type: "text-delta", payload: { text: "rds" } });
    await draft.handle({ type: "tool-call" });
    await draft.handle({ type: "tool-result" });
  };
  const finish = (reason: string) => ({ type: "step-finish", payload: { stepResult: { reason } } });

  it("keeps the draft while a tool runs and leaves it for the final text if the run ends there", async () => {
    const { draft, states, published } = setup();
    await textThenTool(draft);
    await draft.handle(finish("tool-calls"));
    await draft.handle({ type: "finish" });
    expect(states).toEqual([LONG]);
    expect(published).toEqual([]);
  });

  it("publishes the complete accepted text before the next step", async () => {
    const { draft, states, published } = setup();
    await textThenTool(draft);
    await draft.handle(finish("tool-calls"));
    await draft.handle({ type: "step-start" });
    expect(published).toEqual([`${LONG}\nLast words`]);
    expect(states).toEqual([LONG]);
  });

  it("publishes the text before a question that pauses the run", async () => {
    const { draft, states, published } = setup();
    await textThenTool(draft);
    await draft.handle({ type: "tool-call-suspended" });
    expect(published).toEqual([`${LONG}\nLast words`]);
    expect(states).toEqual([LONG]);
  });

  it.each(["retry", "tripwire", "other"])(
    "withdraws text before a tool call when the step finished with %s",
    async (reason) => {
      const { draft, shown, published } = setup();
      await textThenTool(draft);
      await draft.handle(finish(reason));
      await draft.handle({ type: "step-start" });
      expect(shown()).toBe("");
      expect(published).toEqual([]);
    },
  );

  it.each([async () => false, () => Promise.reject(new Error("closed"))])(
    "withdraws accepted text that could not be published",
    async (publish) => {
      const { draft, shown } = setup({ publish });
      await textThenTool(draft);
      await draft.handle(finish("tool-calls"));
      expect(shown()).toBe(LONG);
      await draft.handle({ type: "step-start" });
      expect(shown()).toBe("");
    },
  );

  it.each(["retry", "tripwire", "tool-calls", "other"])(
    "drops the draft of a step that finished with %s",
    async (reason) => {
      const { step, shown, states } = setup();
      await step([`${LONG}\n`], reason);
      expect(states[0]).toBe(LONG);
      expect(shown()).toBe("");
    },
  );

  it("drops the draft when a tool call is written as text", async () => {
    const { step, shown, states } = setup();
    await step([`${LONG}\n`, '<tool name="generate', '_image">\n']);
    expect(states[0]).toBe(LONG);
    expect(shown()).toBe("");
  });

  it("shows nothing in the wrong language", async () => {
    const language = { tag: "zh", name: "Chinese", source: "current" } as const;
    const { step, states } = setup({ language });
    await step([`${LONG}\n`]);
    expect(states).toEqual([]);
  });

  it("updates less often as the draft grows", async () => {
    const updates = async (length: number) => {
      const events: string[] = [];
      let clock = 0;
      const draft = createLiveDraft({
        stream: {
          writeSSE: async ({ data }) => {
            events.push(data);
          },
        },
        isEligible: () => true,
        getBoundary: () => boundary,
        getResponseLanguage: () => undefined,
        publish: async () => false,
        now: () => clock,
      });
      await draft.handle({ type: "step-start" });
      await draft.handle({ type: "text-delta", payload: { text: `${"- item\n".repeat(length)}` } });
      for (let i = 0; i < 100; i++) {
        clock += 50;
        await new Promise((resolve) => setImmediate(resolve));
        await draft.handle({ type: "text-delta", payload: { text: "- item\n" } });
      }
      return events.length;
    };
    expect(await updates(100)).toBeGreaterThan(45);
    expect(await updates(2_000)).toBeLessThan(12);
  });

  it("gives up on the draft instead of failing the run when it cannot be built", async () => {
    let failing = false;
    const { step, shown, states } = setup({
      eligible: () => {
        if (failing) throw new Error("records unavailable");
        failing = states.length > 0;
        return true;
      },
    });
    await step([`${LONG}\n`, "Next line.\n", "Another line.\n"]);
    expect(states[0]).toBe(LONG);
    expect(shown()).toBe("");
  });

  it("does not wait for a stalled client, and still delivers a reset", async () => {
    const release: Array<() => void> = [];
    const events: string[] = [];
    let clock = 0;
    const draft = createLiveDraft({
      stream: {
        writeSSE: ({ data }) => {
          events.push(data);
          return new Promise((resolve) => release.push(resolve));
        },
      },
      isEligible: () => true,
      getBoundary: () => boundary,
      getResponseLanguage: () => undefined,
      publish: async () => false,
      now: () => clock,
    });
    await draft.handle({ type: "step-start" });
    for (let i = 0; i < 20; i++) {
      clock += 1_000;
      await draft.handle({ type: "text-delta", payload: { text: `${LONG}\n` } });
    }
    expect(events).toHaveLength(1);
    draft.reset();
    expect(events).toEqual([JSON.stringify({ text: LONG }), JSON.stringify({ reset: true })]);
  });

  it("never exposes internal names, IDs, markers or markup for any chunking", async () => {
    const fragment = fc.constantFrom(
      LONG,
      "Keep it calm. ",
      "\n",
      "\n\n",
      "保持画面安静。",
      "- item\n",
      "shape:q7Zk29fLmXa1",
      "q7Zk29fLmXa1",
      "`shape:q7Zk29fLmXa1`",
      "q7Zk29... ",
      "[Generation task 1. queued id=abc]",
      "[Verified prior server action: moved. done]",
      "using `generate_image` ",
      "通过 read_canvas ",
      "(primaryArtifact)",
      "（\nprimaryArtifact\n）",
      "`generationTaskId`",
      "position: x=120, y=-40",
      "坐标 10,\n20",
      "</message><message>",
      "MODEL_TIMEOUT happened. ",
    );
    await fc.assert(
      fc.asyncProperty(
        fc.array(fragment, { maxLength: 12 }),
        fc.array(fc.integer({ min: 1, max: 9 }), { minLength: 1, maxLength: 20 }),
        async (fragments, sizes) => {
          const raw = `<message>${LONG}\n${fragments.join("")}</message>`;
          const chunks: string[] = [];
          for (let at = 0, i = 0; at < raw.length; i++) {
            const size = sizes[i % sizes.length]!;
            chunks.push(raw.slice(at, at + size));
            at += size;
          }
          const { step, states } = setup();
          await step(chunks);
          for (const state of states) {
            expect(containsInternalCanvasMetadata(state)).toBe(false);
            expect(state).not.toMatch(INTERNALS);
          }
        },
      ),
      { numRuns: 300 },
    );
  });
});

describe("draftBoundary", () => {
  it.each([
    ["First line.\nSecond li", "First line.\n"],
    ["One sentence. Another on", "One sentence."],
    ["版本 1.5 很好。然后", "版本 1.5 很好。"],
    ["Done.\n[Generation task 1. queued", "Done.\n"],
    ['Done.\n<tool name="x"\n', "Done.\n"],
    ["Done.\nposition: 12,\n", "Done.\n"],
    ["Done.\n(\nprimaryArtifact\n", "Done.\n"],
    ["Done.\n\n| A | B |\n", "Done.\n\n"],
    ["Done.\n\n| A | B |\n|---|---|\n", "Done.\n\n| A | B |\n|---|---|\n"],
    ["No boundary yet", ""],
  ])("cuts %j safely", (text, expected) => {
    expect(text.slice(0, draftBoundary(text))).toBe(expected);
  });
});
