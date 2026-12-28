import assert from "node:assert/strict";
import test from "node:test";
import {
  createNodeFlowDocument,
  migrateNodeFlowDocument,
  type NodeFlowDocument,
  nodeFlowStoredDocumentSchema,
} from "@repo/shared";
import { createNodeFlowNode, editIdleNodeFlow } from "@/lib/node-flow";
import { moveNodeFlowNodes, removeNodeFlowSelectionPruned } from "@/lib/node-flow-editor-actions";
import { flush, setup } from "./use-node-flow-test-harness.ts";

function canvasSavedWithFilmDock(): NodeFlowDocument {
  const document = createNodeFlowDocument();
  const clip = (id: string, y: number) =>
    createNodeFlowNode(
      "video",
      { x: 0, y },
      { id, title: id, media: { id, url: `https://img.berryon.ai/${id}.mp4`, duration: 5 } },
    );
  document.nodes.push(clip("a", 0), clip("b", 300), clip("unused", 600));
  document.nodes.push({
    ...createNodeFlowNode("playlist", { x: 500, y: 0 }, { id: "playlist", title: "Rough cut" }),
    playlist: {
      clips: [
        { nodeId: "b", trimStart: 1, trimEnd: 3 },
        { nodeId: "a", trimStart: 0, trimEnd: 4 },
      ],
      exportQuality: "720p",
    },
  });
  document.timeline = {
    shots: [
      { nodeId: "b", trimStart: 0.5, trimEnd: 4, shotSize: "close-up", dialogue: "Good morning" },
      {
        nodeId: "a",
        narration: "She opens the shop.",
        voiceoverUrl: "https://img.berryon.ai/voice.mp3",
        voiceoverName: "Voice",
        shotSize: "wide",
      },
    ],
    transition: "fade",
    audio: { musicTrack: "soft-pulse", musicVolume: 0.4, duckMusic: true },
    exportQuality: "720p",
  };
  return document;
}

const filmData = (document: NodeFlowDocument) => ({
  timeline: document.timeline,
  playlist: document.nodes.find((node) => node.id === "playlist"),
});

const reopen = (document: unknown) =>
  migrateNodeFlowDocument(nodeFlowStoredDocumentSchema.parse(JSON.parse(JSON.stringify(document))));

test("timeline, storyboard and playlist data survive open, edit, save and reopen", async () => {
  const saved = canvasSavedWithFilmDock();
  const expected = JSON.parse(JSON.stringify(filmData(saved)));
  const opened = reopen(saved);
  assert.deepEqual(filmData(opened), expected);

  const harness = setup({ initialDocument: opened });
  const edit = (update: (document: NodeFlowDocument) => NodeFlowDocument) =>
    harness.render().edit((document) => editIdleNodeFlow(document, update));
  edit((document) => moveNodeFlowNodes(document, [{ id: "a", position: { x: 40, y: 20 } }]));
  edit((document) => ({
    ...document,
    nodes: [
      ...document.nodes.map((node) => (node.id === "b" ? { ...node, title: "Pour" } : node)),
      createNodeFlowNode("text", { x: 900, y: 0 }, { id: "note", text: "New idea" }),
    ],
  }));
  edit((document) => removeNodeFlowSelectionPruned(document, ["unused"], []));
  assert.equal(await harness.render().save(), true);
  await flush();

  const stored = harness.snapshots.at(-1);
  assert.ok(stored);
  assert.deepEqual(stored.nodes.map((node) => node.id).sort(), ["a", "b", "note", "playlist"]);
  assert.deepEqual(filmData(reopen(stored)), expected);
});
