import { describe, expect, it } from "vitest";
import { agentComposerContentSchema, agentMessageSegmentSchema } from "./agent";
import {
  agentComposerPinsSegmentSchema,
  agentMessagePinsSegmentSchema,
  agentPinPixel,
  MAX_AGENT_MESSAGE_PINS,
} from "./agent-pins";

const image = { url: "https://cdn.berryon.ai/projects/p/images/original.png", shapeId: "shape:a" };
const pin = (number: number, extra: Record<string, unknown> = {}) => ({
  id: `pin-${number}`,
  number,
  image,
  x: 0.5,
  y: 0.25,
  ...extra,
});

describe("agent image pins schema", () => {
  it("accepts an ordered pin list with per-pin instructions", () => {
    const parsed = agentComposerPinsSegmentSchema.parse({
      type: "pins",
      items: [
        pin(1, { note: "杯身换宝蓝" }),
        pin(2, { x: 0.4999, y: 0.0449, note: "山形换朱红圆" }),
      ],
    });
    expect(parsed.items.map((item) => [item.number, item.note])).toEqual([
      [1, "杯身换宝蓝"],
      [2, "山形换朱红圆"],
    ]);
  });

  it("rejects coordinates outside the normalized image", () => {
    for (const bad of [{ x: -0.01 }, { y: 1.01 }, { x: Number.NaN }]) {
      expect(
        agentComposerPinsSegmentSchema.safeParse({ type: "pins", items: [pin(1, bad)] }).success,
      ).toBe(false);
    }
  });

  it("rejects inline image bytes and non-uploaded sources", () => {
    for (const url of [
      "data:image/png;base64,iVBORw0KGgo=",
      "blob:https://berryon.ai/1",
      "http://cdn.berryon.ai/a.png",
    ]) {
      expect(
        agentComposerPinsSegmentSchema.safeParse({
          type: "pins",
          items: [pin(1, { image: { url } })],
        }).success,
      ).toBe(false);
    }
  });

  it("requires unique ids, 1..n numbering and a bounded list", () => {
    expect(
      agentComposerPinsSegmentSchema.safeParse({ type: "pins", items: [pin(1), pin(1)] }).success,
    ).toBe(false);
    expect(
      agentComposerPinsSegmentSchema.safeParse({ type: "pins", items: [pin(2)] }).success,
    ).toBe(false);
    const tooMany = Array.from({ length: MAX_AGENT_MESSAGE_PINS + 1 }, (_, index) =>
      pin(index + 1),
    );
    expect(agentComposerPinsSegmentSchema.safeParse({ type: "pins", items: tooMany }).success).toBe(
      false,
    );
  });

  it("rejects unknown fields so pins cannot smuggle extra payloads", () => {
    expect(
      agentComposerPinsSegmentSchema.safeParse({
        type: "pins",
        items: [pin(1, { imageData: "AAAA" })],
      }).success,
    ).toBe(false);
  });

  it("allows one pins segment per composer message", () => {
    const segment = { type: "pins", items: [pin(1, { note: "x" })] };
    expect(
      agentComposerContentSchema.safeParse([{ type: "text", content: "改这里" }, segment]).success,
    ).toBe(true);
    expect(agentComposerContentSchema.safeParse([segment, segment]).success).toBe(false);
  });

  it("persists server-verified resource identity on message pins", () => {
    const source = {
      resourceKey: "projects/p/images/original.png",
      contentHash: "a".repeat(64),
      width: 1600,
      height: 2000,
    };
    const parsed = agentMessageSegmentSchema.parse({
      type: "pins",
      items: [pin(1, { source })],
    });
    expect(parsed).toMatchObject({ type: "pins", items: [{ source }] });
    expect(
      agentMessagePinsSegmentSchema.safeParse({
        type: "pins",
        items: [pin(1, { source: { ...source, contentHash: "not-a-hash" } })],
      }).success,
    ).toBe(false);
  });

  it("converts normalized pins into clamped source pixels", () => {
    expect(agentPinPixel({ x: 0.282887, y: 0.713623 }, { width: 1600, height: 2000 })).toEqual({
      x: 453,
      y: 1427,
    });
    expect(agentPinPixel({ x: 1, y: 1 }, { width: 1600, height: 2000 })).toEqual({
      x: 1599,
      y: 1999,
    });
  });
});
