import { describe, expect, it } from "vitest";
import { createNodeFlowDocument, nodeFlowDocumentSchema } from "./node-flow";
import { flowShotsResponseSchema, MAX_FLOW_SHOTS } from "./node-flow-shots";

const shot = { scene: " A shop ", motion: "", line: "", seconds: 4.4, cast: [] };

describe("shot list from the model", () => {
  it("cleans long text, odd lengths and extra shots instead of failing", () => {
    const parsed = flowShotsResponseSchema.parse({
      cast: Array.from({ length: 9 }, (_, index) => ({ name: `Cast ${index}`, look: "x" })),
      shots: [
        { ...shot, line: "a".repeat(900), seconds: 60 },
        { scene: "Only a scene" },
        ...Array.from({ length: 40 }, () => shot),
      ],
    });
    expect(parsed.cast).toHaveLength(6);
    expect(parsed.shots).toHaveLength(MAX_FLOW_SHOTS);
    expect(parsed.shots[0]).toMatchObject({ scene: "A shop", seconds: 15 });
    expect(parsed.shots[0]?.line).toHaveLength(300);
    expect(parsed.shots[1]).toEqual({
      scene: "Only a scene",
      motion: "",
      line: "",
      speaker: "",
      seconds: 5,
      cast: [],
    });
    expect(parsed.shots[2]?.seconds).toBe(4);
  });

  it("rejects a list without shots or a shot without a picture", () => {
    expect(flowShotsResponseSchema.safeParse({ cast: [], shots: [] }).success).toBe(false);
    expect(
      flowShotsResponseSchema.safeParse({ cast: [], shots: [{ ...shot, scene: " " }] }).success,
    ).toBe(false);
  });
});

it("keeps a shot table on text nodes only", () => {
  const node = (type: "text" | "image") => ({
    id: "a",
    type,
    position: { x: 0, y: 0 },
    title: "",
    media: null,
    draft: { prompt: "", count: 1 as const },
    origin: null,
    shots: { aspectRatio: "16:9" as const, cast: [], shots: [] },
  });
  const parse = (type: "text" | "image") =>
    nodeFlowDocumentSchema.safeParse({ ...createNodeFlowDocument(), nodes: [node(type)] }).success;
  expect(parse("text")).toBe(true);
  expect(parse("image")).toBe(false);
});
