import { describe, expect, it } from "vitest";
import {
  createNodeFlowDocument,
  nodeFlowDocumentSchema,
  nodeFlowVideoDraftSchema,
} from "./node-flow";

const settings = {
  model: "seedance-2.0" as const,
  mode: "start-end" as const,
  duration: 8,
  aspectRatio: "9:16" as const,
  resolution: "1080p" as const,
};

describe("node flow persisted video settings", () => {
  it("retains optional video settings while accepting older documents", () => {
    const document = createNodeFlowDocument();
    document.nodes.push({
      id: "video",
      type: "video",
      title: "Video",
      position: { x: 0, y: 0 },
      media: null,
      origin: null,
      draft: { prompt: "Move", count: 1 },
    });
    expect(nodeFlowDocumentSchema.parse(document).nodes[0].draft.video).toBeUndefined();
    document.nodes[0].draft.video = settings;
    expect(
      nodeFlowDocumentSchema.parse(JSON.parse(JSON.stringify(document))).nodes[0].draft.video,
    ).toEqual(settings);
  });

  it("rejects unknown fields and malformed settings at the document boundary", () => {
    for (const changes of [
      { model: "unsupported" },
      { mode: "edit" },
      { duration: "8" },
      { duration: 0 },
      { duration: 31 },
      { duration: 4.5 },
      { aspectRatio: "bad" },
      { resolution: "4k" },
      { extra: true },
    ])
      expect(nodeFlowVideoDraftSchema.safeParse({ ...settings, ...changes }).success).toBe(false);
  });
});
