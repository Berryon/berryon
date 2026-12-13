import assert from "node:assert/strict";
import test, { after, afterEach } from "node:test";
import { createNodeFlowDocument } from "@repo/shared";
import { installDomTestGlobals } from "@/lib/dom-test-setup";
import { createNodeFlowNode } from "@/lib/node-flow";

const dom = installDomTestGlobals();
const { cleanup, render, fireEvent } = await import("@testing-library/react");
const { NodeFlowClipMetadata } = await import("./node-flow-clip-metadata");

afterEach(cleanup);
after(() => dom.restore());

test("renders hidden metadata probes only for video and audio sources feeding video nodes without duration", () => {
  const doc = createNodeFlowDocument();
  doc.nodes = [
    createNodeFlowNode(
      "video",
      { x: 0, y: 0 },
      { id: "vid-no-dur", media: { id: "m1", url: "https://img.berryon.ai/v1.mp4" } },
    ),
    createNodeFlowNode(
      "audio",
      { x: 0, y: 200 },
      { id: "aud-no-dur", media: { id: "m2", url: "https://img.berryon.ai/a1.mp3" } },
    ),
    createNodeFlowNode(
      "video",
      { x: 0, y: 400 },
      {
        id: "vid-with-dur",
        media: { id: "m3", url: "https://img.berryon.ai/v2.mp4", duration: 5 },
      },
    ),
    createNodeFlowNode(
      "video",
      { x: 0, y: 600 },
      { id: "vid-unconnected", media: { id: "m4", url: "https://img.berryon.ai/v3.mp4" } },
    ),
    createNodeFlowNode(
      "image",
      { x: 0, y: 800 },
      { id: "img-connected", media: { id: "m5", url: "https://img.berryon.ai/i1.png" } },
    ),
    createNodeFlowNode("video", { x: 500, y: 0 }, { id: "target-video" }),
    createNodeFlowNode("playlist", { x: 500, y: 300 }, { id: "target-playlist" }),
  ];
  doc.edges = [
    { id: "e1", source: "vid-no-dur", target: "target-video" },
    { id: "e2", source: "aud-no-dur", target: "target-video" },
    { id: "e3", source: "vid-with-dur", target: "target-video" },
    { id: "e4", source: "img-connected", target: "target-video" },
    { id: "e5", source: "vid-unconnected", target: "target-playlist" },
  ];

  const hydrated: Array<{ nodeId: string; url: string; duration: number }> = [];
  const { container } = render(
    <NodeFlowClipMetadata
      document={doc}
      hydrateClipDuration={(nodeId, url, duration) => {
        hydrated.push({ nodeId, url, duration });
      }}
    />,
  );

  const videos = container.querySelectorAll("video");
  const audios = container.querySelectorAll("audio");
  assert.equal(videos.length, 1);
  assert.equal(audios.length, 1);
  assert.equal(videos[0]?.getAttribute("src"), "https://img.berryon.ai/v1.mp4");
  assert.equal(audios[0]?.getAttribute("src"), "https://img.berryon.ai/a1.mp3");

  // Invalid durations (0, NaN, Infinity) are ignored
  for (const invalid of [0, Number.NaN, Number.POSITIVE_INFINITY, -2, 100_001]) {
    Object.defineProperty(videos[0], "duration", { value: invalid, configurable: true });
    fireEvent.loadedMetadata(videos[0]!);
  }
  assert.deepEqual(hydrated, []);

  // Valid finite duration invokes hydrateClipDuration
  Object.defineProperty(videos[0], "duration", { value: 7.25, configurable: true });
  fireEvent.loadedMetadata(videos[0]!);
  Object.defineProperty(audios[0], "duration", { value: 3.5, configurable: true });
  fireEvent.loadedMetadata(audios[0]!);

  assert.deepEqual(hydrated, [
    { nodeId: "vid-no-dur", url: "https://img.berryon.ai/v1.mp4", duration: 7.25 },
    { nodeId: "aud-no-dur", url: "https://img.berryon.ai/a1.mp3", duration: 3.5 },
  ]);
});
