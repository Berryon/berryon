import assert from "node:assert/strict";
import test from "node:test";
import { createNodeFlowDocument } from "@repo/shared";
import { createNodeFlowNode } from "@/lib/node-flow";
import { hasFinishedNodeFlowVideo } from "./film-ready";

test("Film is offered only once a video on the canvas has finished media", () => {
  const document = createNodeFlowDocument();
  const media = { id: "m", url: "https://img.berryon.ai/m.png" };
  document.nodes.push(createNodeFlowNode("image", { x: 0, y: 0 }, { id: "image", media }));
  document.nodes.push(createNodeFlowNode("video", { x: 0, y: 0 }, { id: "pending" }));
  assert.equal(hasFinishedNodeFlowVideo(document), false);
  document.nodes.push(
    createNodeFlowNode(
      "video",
      { x: 0, y: 0 },
      { id: "done", media: { id: "v", url: "https://img.berryon.ai/v.mp4" } },
    ),
  );
  assert.equal(hasFinishedNodeFlowVideo(document), true);
});
