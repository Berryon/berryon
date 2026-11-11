import { describe, expect, it } from "vitest";

import {
  agentContextSchema,
  MAX_AGENT_CONTEXT_PROP_STRING_VALUE,
  MAX_AGENT_CONTEXT_TOTAL_PROP_CHARS,
} from "./agent-context";

describe("agent context schema", () => {
  it("validates the shared Agent Context contract", () => {
    const parsed = agentContextSchema.parse({
      shapes: [
        {
          id: "shape:logo",
          type: "image",
          x: 10,
          y: 20,
          w: 300,
          h: 200,
          props: { assetUrl: "https://cdn.berryon.ai/logo.webp" },
          meta: { source: "ai-generated" },
        },
      ],
      selectedShapeIds: ["shape:logo"],
      viewportBounds: { x: 0, y: 0, w: 1280, h: 720 },
      brandKit: {
        brandName: "Lovart",
        styleSummary: "Neo brutalist furniture visuals",
        colors: ["#111111", "#F97316"],
        typography: "bold grotesk",
      },
      assets: [
        {
          id: "asset:logo",
          mediaType: "image",
          url: "https://cdn.berryon.ai/logo.webp",
          name: "Logo",
          width: 1024,
          height: 1024,
        },
      ],
      taskSummaries: [
        {
          id: "task:1",
          type: "image_generate",
          status: "succeeded",
          source: "agent",
          prompt: "Neo brutalist logo",
          model: "nano-banana-2",
          resultCount: 1,
        },
      ],
    });

    expect(parsed.shapes[0].id).toBe("shape:logo");
    expect(parsed.selectedShapeIds).toEqual(["shape:logo"]);
    expect(parsed.brandKit?.brandName).toBe("Lovart");
    expect(parsed.assets).toHaveLength(1);
    expect(parsed.taskSummaries).toHaveLength(1);
  });

  it("accepts optional safe snapshot sequences and rejects invalid ordering markers", () => {
    const context = {
      shapes: [],
      selectedShapeIds: [],
      viewportBounds: { x: 0, y: 0, w: 1280, h: 720 },
    };
    expect(agentContextSchema.parse(context).snapshotSequence).toBeUndefined();
    for (const snapshotSequence of [0, 1, Number.MAX_SAFE_INTEGER]) {
      expect(agentContextSchema.parse({ ...context, snapshotSequence }).snapshotSequence).toBe(
        snapshotSequence,
      );
    }
    for (const snapshotSequence of [
      -1,
      1.5,
      Number.MAX_SAFE_INTEGER + 1,
      Number.POSITIVE_INFINITY,
      Number.NaN,
    ]) {
      expect(agentContextSchema.safeParse({ ...context, snapshotSequence }).success).toBe(false);
    }
  });

  it("defaults optional context collections to empty arrays", () => {
    const parsed = agentContextSchema.parse({
      shapes: [],
      selectedShapeIds: [],
      viewportBounds: { x: 0, y: 0, w: 1280, h: 720 },
    });

    expect(parsed.assets).toEqual([]);
    expect(parsed.taskSummaries).toEqual([]);
  });

  it("rejects invalid viewport bounds", () => {
    expect(() =>
      agentContextSchema.parse({
        shapes: [],
        selectedShapeIds: [],
        viewportBounds: { x: 0, y: 0, w: 0, h: 720 },
      }),
    ).toThrow();
  });

  it("rejects context collections beyond the schema caps", () => {
    const base = {
      selectedShapeIds: [] as string[],
      viewportBounds: { x: 0, y: 0, w: 1280, h: 720 },
    };
    const shape = { id: "shape:1", type: "image", x: 0, y: 0, w: 100, h: 100 };

    expect(() =>
      agentContextSchema.parse({
        ...base,
        shapes: Array.from({ length: 501 }, () => ({ ...shape, id: `shape:${Math.random()}` })),
      }),
    ).toThrow(/<=500/);

    expect(() =>
      agentContextSchema.parse({
        ...base,
        shapes: [],
        selectedShapeIds: Array.from({ length: 101 }, (_, i) => `shape:${i}`),
      }),
    ).toThrow(/<=100/);

    expect(() =>
      agentContextSchema.parse({
        ...base,
        shapes: [
          {
            ...shape,
            props: Object.fromEntries(Array.from({ length: 101 }, (_, i) => [`key:${i}`, "value"])),
          },
        ],
        selectedShapeIds: ["shape:1"],
      }),
    ).toThrow(/at most 100 keys/);

    expect(() =>
      agentContextSchema.parse({
        ...base,
        shapes: [{ ...shape, id: "x".repeat(4_001) }],
        selectedShapeIds: ["shape:1"],
      }),
    ).toThrow(/<=4000/);
  });

  it("bounds hidden canvas content without reducing the model-facing index budget", () => {
    const base = {
      selectedShapeIds: [] as string[],
      viewportBounds: { x: 0, y: 0, w: 1280, h: 720 },
    };
    const content = "x".repeat(MAX_AGENT_CONTEXT_PROP_STRING_VALUE);

    expect(
      agentContextSchema.parse({
        ...base,
        shapes: [
          { id: "shape:note", type: "script", x: 0, y: 0, w: 100, h: 100, props: { content } },
        ],
      }).shapes[0].props?.content,
    ).toBe(content);
    expect(() =>
      agentContextSchema.parse({
        ...base,
        shapes: [
          {
            id: "shape:too-long",
            type: "script",
            x: 0,
            y: 0,
            w: 100,
            h: 100,
            props: { content: `${content}x` },
          },
        ],
      }),
    ).toThrow(/at most 64000/);
    expect(() =>
      agentContextSchema.parse({
        ...base,
        shapes: Array.from(
          { length: Math.floor(MAX_AGENT_CONTEXT_TOTAL_PROP_CHARS / content.length) + 1 },
          (_, index) => ({
            id: `shape:${index}`,
            type: "script",
            x: 0,
            y: 0,
            w: 100,
            h: 100,
            props: { content },
          }),
        ),
      }),
    ).toThrow(/total at most 4000000/);
  });
});
