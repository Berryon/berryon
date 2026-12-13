import assert from "node:assert/strict";
import test from "node:test";
import { createNodeFlowDocument } from "@repo/shared";
import { createNodeFlowNode } from "./node-flow.ts";
import { applyNodeFlowImageLoad } from "./node-flow-image-display.ts";

test("applyNodeFlowImageLoad preserves user-resized dimensions when userResized is true", () => {
  const doc = createNodeFlowDocument();
  const image = {
    ...createNodeFlowNode(
      "image",
      { x: 0, y: 0 },
      {
        id: "img-1",
        media: { id: "media-1", url: "https://img.berryon.ai/photo.png" },
        size: { width: 520, height: 390 },
      },
    ),
    userResized: true,
  };
  doc.nodes.push(image);

  const next = applyNodeFlowImageLoad(
    doc,
    "img-1",
    { id: "media-1", url: "https://img.berryon.ai/photo.png" },
    { width: 1920, height: 1080 },
  );
  const updated = next.nodes.find((n) => n.id === "img-1");
  assert.deepEqual(updated?.size, { width: 520, height: 390 });
  assert.equal(updated?.userResized, true);
  assert.deepEqual(updated?.imageDisplayMetadata, {
    url: "https://img.berryon.ai/photo.png",
    width: 1920,
    height: 1080,
  });

  const autoDoc = createNodeFlowDocument();
  autoDoc.nodes.push(
    createNodeFlowNode(
      "image",
      { x: 0, y: 0 },
      {
        id: "img-2",
        media: { id: "media-2", url: "https://img.berryon.ai/wide.png" },
      },
    ),
  );
  const calibrated = applyNodeFlowImageLoad(
    autoDoc,
    "img-2",
    { id: "media-2", url: "https://img.berryon.ai/wide.png" },
    { width: 1600, height: 800 },
  );
  assert.deepEqual(calibrated.nodes.find((n) => n.id === "img-2")?.size, {
    width: 500,
    height: 250,
  });
});
