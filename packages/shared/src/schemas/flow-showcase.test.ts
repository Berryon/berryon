import { describe, expect, it } from "vitest";
import { generateImageSchema } from "./ai-image";
import {
  publishFlowShowcaseSchema,
  resolveFlowShowcaseCopy,
  toFlowShowcaseDocument,
} from "./flow-showcase";
import { createNodeFlowDocument, nodeFlowDocumentSchema } from "./node-flow";

describe("flow showcases", () => {
  it("accepts only admin visibility on publication, including when omitted", () => {
    const card = {
      projectId: crypto.randomUUID(),
      copy: { en: { title: "Forest", logline: "A trail", style: "Felt", learnPoints: [] } },
      filmUrl: "https://cdn.berryon.ai/projects/demo/film.mp4",
      coverUrl: "https://cdn.berryon.ai/projects/demo/cover.png",
      runtimeSeconds: 15,
      aspectRatio: "16:9",
    };
    expect(publishFlowShowcaseSchema.parse(card).visibility).toBe("admin");
    expect(publishFlowShowcaseSchema.parse({ ...card, visibility: "admin" }).visibility).toBe(
      "admin",
    );
    expect(publishFlowShowcaseSchema.safeParse({ ...card, visibility: "public" }).success).toBe(
      false,
    );
  });

  it("keeps the canvas and its media while removing owner execution state without mutating the source", () => {
    const runId = crypto.randomUUID();
    const mediaId = crypto.randomUUID();
    const url = "https://cdn.berryon.ai/projects/demo/poster.png";
    const base = {
      position: { x: 0, y: 0 },
      media: null,
      origin: null,
      draft: { prompt: "", count: 1 },
    };
    const source = nodeFlowDocumentSchema.parse({
      ...createNodeFlowDocument(),
      viewport: { x: -900, y: 400, zoom: 0.3 },
      viewportInitialized: true,
      nodes: [
        {
          id: "poster",
          type: "image",
          title: "Poster",
          position: { x: 1, y: 2 },
          media: { id: mediaId, url },
          imageDisplayMetadata: { url, width: 1280, height: 720 },
          draft: { prompt: "Forest", count: 1 },
          origin: { runId, mediaId },
          resultPreview: { runId, mediaId },
          resultHistory: [{ runId, mediaIds: [mediaId] }],
        },
        { ...base, id: "script", type: "text", title: "Script", text: "Into the woods" },
        {
          ...base,
          id: "clip",
          type: "video",
          title: "Clip",
          media: { id: "video", url: "https://cdn.berryon.ai/projects/demo/clip.mp4" },
        },
        {
          ...base,
          id: "audio",
          type: "audio",
          title: "Birdsong",
          media: { id: "ambient", url: "https://cdn.berryon.ai/projects/demo/ambient.mp3" },
        },
        {
          ...base,
          id: "edit",
          type: "playlist",
          title: "Cut",
          playlist: {
            clips: [
              { nodeId: "clip", trimStart: 2, trimEnd: 4 },
              { nodeId: "clip", trimStart: 0, trimEnd: 1 },
            ],
          },
        },
      ],
      groups: [{ id: "shots", title: "Shots", color: "blue", nodeIds: ["poster", "clip"] }],
      stacks: [{ id: "story", nodeIds: ["script", "audio"], collapsed: true }],
      timeline: {
        shots: [{ nodeId: "clip", voiceoverUrl: "https://cdn.berryon.ai/projects/demo/voice.mp3" }],
        transition: "fade",
        audio: { musicUrl: "https://cdn.berryon.ai/projects/demo/music.mp3" },
      },
      runs: [
        {
          id: runId,
          nodeId: "poster",
          taskId: crypto.randomUUID(),
          status: "succeeded",
          request: {
            kind: "image",
            input: generateImageSchema.parse({ projectId: crypto.randomUUID(), prompt: "Forest" }),
          },
          inputs: [],
          results: [{ mediaId, url, mediaType: "image" }],
          error: null,
        },
      ],
    });
    const snapshot = nodeFlowDocumentSchema.parse(toFlowShowcaseDocument(source));
    expect(snapshot.runs).toEqual([]);
    // The clone fits its content on first open instead of inheriting the publisher's pan and zoom.
    expect(snapshot.viewportInitialized).toBe(false);
    expect(source.viewportInitialized).toBe(true);
    expect(snapshot.nodes.slice(1)).toEqual(source.nodes.slice(1));
    expect(snapshot.groups).toEqual(source.groups);
    expect(snapshot.stacks).toEqual(source.stacks);
    expect(snapshot.timeline).toEqual(source.timeline);
    expect(snapshot.nodes[0]).toMatchObject({
      media: { id: mediaId, url },
      imageDisplayMetadata: { url, width: 1280, height: 720 },
      origin: null,
      draft: source.nodes[0].draft,
    });
    expect(snapshot.nodes[0]).not.toHaveProperty("resultPreview");
    expect(snapshot.nodes[0]).not.toHaveProperty("resultHistory");
    expect(source.nodes[0].origin).toEqual({ runId, mediaId });
    expect(source.runs).toHaveLength(1);
  });

  it("uses Chinese copy when present and falls back to English otherwise", () => {
    const en = { title: "Forest", logline: "A trail", style: "Felt", learnPoints: [] };
    const zh = { ...en, title: "森林" };
    const copy = { en, "zh-CN": zh };
    expect(resolveFlowShowcaseCopy(copy, "zh-CN")).toBe(zh);
    expect(resolveFlowShowcaseCopy({ en }, "zh-CN")).toBe(en);
    expect(resolveFlowShowcaseCopy(copy, "fr")).toBe(en);
  });
});
