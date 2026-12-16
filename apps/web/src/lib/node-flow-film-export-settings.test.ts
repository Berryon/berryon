import assert from "node:assert/strict";
import test from "node:test";
import {
  createNodeFlowDocument,
  type NodeFlowDocument,
  nodeFlowDocumentSchema,
} from "@repo/shared";
import { createNodeFlowNode } from "./node-flow";
import {
  buildNodeFlowPlaylistPlan,
  createNodeFlowPlaylist,
  moveNodeFlowPlaylistClip,
  setNodeFlowPlaylistExportQuality,
} from "./node-flow-playlist";
import {
  buildNodeFlowTimeline,
  moveNodeFlowTimelineShot,
  setNodeFlowTimelineExportQuality,
  setNodeFlowTimelineTransition,
} from "./node-flow-timeline";
import { buildNodeFlowVideoClipPlan } from "./node-flow-video-clip";

const VIDEO = {
  model: "veo-3.1-fast-generate-preview",
  mode: "text",
  duration: 4,
  aspectRatio: "16:9",
} as const;

function documentWithClips(): NodeFlowDocument {
  const document = createNodeFlowDocument();
  for (const [index, id] of ["a", "b"].entries()) {
    document.nodes.push(
      createNodeFlowNode(
        "video",
        { x: index * 500, y: 0 },
        {
          id,
          title: `Shot ${id}`,
          video: VIDEO,
          media: { id: `m-${id}`, url: `https://cdn.test/${id}.mp4` },
        },
      ),
    );
  }
  return document;
}

/** What a reload does: serialize, parse through the shared document schema, rebuild the plan. */
function reload(document: NodeFlowDocument): NodeFlowDocument {
  const parsed = nodeFlowDocumentSchema.safeParse(JSON.parse(JSON.stringify(document)));
  assert.equal(parsed.success, true, parsed.success ? "" : parsed.error.message);
  return parsed.data as NodeFlowDocument;
}

test("timeline export quality defaults to 1080p and survives a reload once chosen", () => {
  const document = documentWithClips();
  assert.equal(buildNodeFlowTimeline(document).exportQuality, "1080p");
  const chosen = setNodeFlowTimelineExportQuality(document, "720p");
  assert.equal(chosen.timeline?.exportQuality, "720p");
  assert.equal(buildNodeFlowTimeline(reload(chosen)).exportQuality, "720p");
});

test("other timeline edits keep the chosen export quality", () => {
  const chosen = setNodeFlowTimelineExportQuality(documentWithClips(), "720p");
  const moved = moveNodeFlowTimelineShot(chosen, "a", 1);
  assert.notEqual(moved, chosen);
  const faded = setNodeFlowTimelineTransition(moved, "fade");
  assert.equal(buildNodeFlowTimeline(reload(faded)).exportQuality, "720p");
});

test("choosing the default again removes the field and a no-op keeps the document", () => {
  const chosen = setNodeFlowTimelineExportQuality(documentWithClips(), "720p");
  assert.equal(setNodeFlowTimelineExportQuality(chosen, "720p"), chosen);
  const reset = setNodeFlowTimelineExportQuality(chosen, "1080p");
  assert.equal(reset.timeline?.exportQuality, undefined);
  assert.equal(buildNodeFlowTimeline(reload(reset)).exportQuality, "1080p");
});

test("playlist export quality persists, survives clip edits and reaches the export plan", () => {
  const { document, playlistId } = createNodeFlowPlaylist(documentWithClips(), ["a", "b"]);
  assert.ok(playlistId);
  assert.equal(buildNodeFlowPlaylistPlan(document, playlistId)?.exportQuality, "1080p");
  const chosen = setNodeFlowPlaylistExportQuality(document, playlistId, "720p");
  assert.equal(setNodeFlowPlaylistExportQuality(chosen, playlistId, "720p"), chosen);
  const moved = moveNodeFlowPlaylistClip(chosen, playlistId, 0, 1);
  assert.notEqual(moved, chosen);
  const reloaded = reload(moved);
  assert.equal(buildNodeFlowPlaylistPlan(reloaded, playlistId)?.exportQuality, "720p");
  const reset = setNodeFlowPlaylistExportQuality(reloaded, playlistId, "1080p");
  const node = reset.nodes.find((item) => item.id === playlistId);
  assert.equal(node?.playlist?.exportQuality, undefined);
});

test("a single-clip trim plan has no resolution so the exporter keeps the source size", () => {
  const plan = buildNodeFlowVideoClipPlan(documentWithClips(), "a", 0, 2);
  assert.ok(plan);
  assert.equal(plan.exportQuality, undefined);
});
