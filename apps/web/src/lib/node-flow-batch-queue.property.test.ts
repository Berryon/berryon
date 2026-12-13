import assert from "node:assert/strict";
import test from "node:test";
import { createNodeFlowDocument } from "@repo/shared";
import fc from "fast-check";
import { createNodeFlowNode } from "./node-flow";
import { createNodeFlowBatchQueue } from "./node-flow-batch-queue";

test("batch eligibility follows connected text when the video prompt is blank", () => {
  fc.assert(
    fc.property(
      fc.array(
        fc.oneof(fc.constant("  "), fc.constant(""), fc.string({ minLength: 1, maxLength: 64 })),
        { minLength: 1, maxLength: 8 },
      ),
      (scripts) => {
        const doc = createNodeFlowDocument();
        const video = createNodeFlowNode("video", { x: 0, y: 0 }, { id: "clip", prompt: " " });
        doc.nodes.push(video);
        scripts.forEach((text, i) => {
          const source = createNodeFlowNode("text", { x: 0, y: i }, { id: `script-${i}` });
          source.text = text;
          doc.nodes.push(source);
          doc.edges.push({ id: `edge-${i}`, source: source.id, target: video.id });
        });
        const queue = createNodeFlowBatchQueue(doc, [video.id, video.id], 0);
        assert.equal(queue.entries.length, scripts.some((text) => text.trim()) ? 1 : 0);
      },
    ),
    { seed: 412 },
  );
});
