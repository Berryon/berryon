import type { AgentContextInput, AgentMessageSegment } from "@repo/shared";
import { describe, expect, it } from "vitest";
import { buildAgentSessionRequest } from "./model-request";

const url = "https://img.berryon.art/projects/project/uploaded-room.png";
const canvas: AgentContextInput = {
  shapes: [
    {
      id: "shape:room",
      type: "image",
      x: 0,
      y: 0,
      w: 1024,
      h: 768,
      props: { assetUrl: url, source: "upload", originalWidth: 1707, originalHeight: 1280 },
    },
  ],
  selectedShapeIds: ["shape:room"],
  viewportBounds: { x: 0, y: 0, w: 1440, h: 960 },
};
const content: AgentMessageSegment[] = [
  {
    type: "references",
    items: [{ id: "current:room", label: "房间", mediaType: "image", source: "attached", url }],
  },
];

function request(currentMessage: string, canvasContext = canvas) {
  return buildAgentSessionRequest({
    currentMessage,
    canvasContext,
    chatHistory: [],
    persistedContent: content,
    tools: [],
  }).request;
}

function referenceFacts(canvasContext = canvas) {
  const messages = request("布置这个房间", canvasContext).initialMessages;
  const blocks = messages.flatMap((message) =>
    typeof message.content === "string" ? [] : message.content,
  );
  const text = blocks.flatMap((block) => (block.type === "text" ? [block.text] : [])).join("\n");
  const match = text.match(/facts=(\{[^\n]+\})/);
  expect(match).not.toBeNull();
  return { blocks, facts: JSON.parse(match![1]) };
}

describe("current image reference facts", () => {
  it("keeps provided pixels, original pixel metadata and display bounds distinct", () => {
    const { blocks, facts } = referenceFacts();
    expect(blocks).toContainEqual({ type: "image", url });
    expect(facts).toEqual({
      visualInContext: true,
      sourcePixels: { width: 1707, height: 1280, provenance: "canvas_metadata" },
      canvasShapeId: "shape:room",
      displayBounds: { width: 1024, height: 768 },
    });
  });

  it("does not invent source pixels from display bounds when metadata is missing", () => {
    const { facts } = referenceFacts({
      ...canvas,
      shapes: [{ ...canvas.shapes[0], props: { assetUrl: url } }],
    });
    expect(facts.sourcePixels).toBeNull();
    expect(facts.displayBounds).toEqual({ width: 1024, height: 768 });
  });

  it("does not attach unrelated canvas dimensions to a reference", () => {
    const { facts } = referenceFacts({
      ...canvas,
      shapes: [
        { ...canvas.shapes[0], props: { ...canvas.shapes[0].props, assetUrl: `${url}.other` } },
      ],
    });
    expect(facts.sourcePixels).toBeNull();
    expect(facts.canvasShapeId).toBeUndefined();
  });

  it("loads packaging and design guidance only for relevant tasks or commitments", () => {
    expect(
      request("把这个房间布置成婚房")
        .system.map((block) => block.text)
        .join("\n"),
    ).not.toContain("physical packshot");
    expect(
      request("生成实体包装正面")
        .system.map((block) => block.text)
        .join("\n"),
    ).toContain("physical packshot");
    expect(
      request("继续生成", {
        ...canvas,
        shapes: [
          { ...canvas.shapes[0], props: { ...canvas.shapes[0].props, committedIdentity: "Nova" } },
        ],
      })
        .system.map((block) => block.text)
        .join("\n"),
    ).toContain("exact application-owned identity name");
  });
});
