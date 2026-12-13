import assert from "node:assert/strict";
import test from "node:test";
import { fileMatchesAccept } from "../../components/assets/asset-upload";
import { createNodeFlowNode } from "../../lib/node-flow.ts";
import {
  createNodeFlowUploadBatch,
  NODE_FLOW_UPLOAD_ACCEPT,
  nodeFlowUploadAccept,
  nodeFlowUploadType,
} from "./node-flow-upload-batch.ts";

test("a valid MP3 passes picker validation and maps to audio without allowing a mismatched target", () => {
  const audio = createNodeFlowNode("audio", { x: 0, y: 0 }, { id: "audio" });
  const mp3 = { name: "voice.mp3", type: "audio/mpeg" };
  assert.equal(nodeFlowUploadAccept(null), NODE_FLOW_UPLOAD_ACCEPT);
  assert.ok(fileMatchesAccept(mp3, nodeFlowUploadAccept(audio)));
  assert.equal(fileMatchesAccept(mp3, nodeFlowUploadAccept({ type: "video" })), false);
  assert.equal(nodeFlowUploadType("audio", audio), "audio");
  assert.equal(nodeFlowUploadType("image", audio), null);
  assert.equal(nodeFlowUploadType("video", audio), null);
  assert.equal(nodeFlowUploadType("prompt"), null);
  assert.equal(
    fileMatchesAccept({ ...mp3, type: "audio/unknown" }, NODE_FLOW_UPLOAD_ACCEPT),
    false,
  );
});

test("uploads retain the accepted target and position, reject overlap and never replace changed targets", () => {
  const uploads = createNodeFlowUploadBatch();
  const target = createNodeFlowNode("image", { x: 0, y: 0 }, { id: "reference" });
  const input = { ownerId: "alice", projectId: "canvas", target, position: { x: 10, y: 20 } };
  const batch = uploads.start(input);
  assert.ok(batch);
  assert.equal(uploads.start({ ...input, target: null }), null);
  assert.deepEqual(batch.position, { x: 10, y: 20 });
  assert.equal(uploads.canApply(false, target), true);
  assert.equal(uploads.canApply(true, target), false);
  assert.equal(uploads.canApply(false), false);
  assert.equal(uploads.canApply(false, { ...target, type: "video" }), false);
  assert.equal(
    uploads.canApply(false, {
      ...target,
      media: { id: "replacement", url: "https://example.com/replacement.png" },
    }),
    false,
  );
  uploads.finish(batch);
  const next = uploads.start({ ...input, target: null });
  assert.ok(next);
  assert.equal(uploads.canApply(false), true);
  batch.position = { x: 500, y: 20 };
  assert.deepEqual(next.position, { x: 10, y: 20 });
});

test("account/project changes and unmount cancellation permanently invalidate the accepted batch", () => {
  for (const cancel of [
    (uploads: ReturnType<typeof createNodeFlowUploadBatch>) => uploads.sync("bob", "canvas"),
    (uploads: ReturnType<typeof createNodeFlowUploadBatch>) => uploads.sync(null, "canvas"),
    (uploads: ReturnType<typeof createNodeFlowUploadBatch>) => uploads.sync("alice", "other"),
    (uploads: ReturnType<typeof createNodeFlowUploadBatch>) => uploads.cancel(),
  ]) {
    const uploads = createNodeFlowUploadBatch();
    const input = { ownerId: "alice", projectId: "canvas", target: null, position: null };
    const batch = uploads.start(input);
    assert.ok(batch);
    cancel(uploads);
    uploads.sync("alice", "canvas");
    assert.equal(uploads.canApply(false), false);
    assert.equal(uploads.start(input), null);
    uploads.finish(batch);
    assert.ok(uploads.start(input));
    assert.equal(uploads.canApply(false), true);
  }
});
