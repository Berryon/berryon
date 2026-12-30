import assert from "node:assert/strict";
import test from "node:test";
import { fileMatchesAccept } from "../../components/assets/asset-upload";
import { createNodeFlowNode } from "../../lib/node-flow.ts";
import {
  createNodeFlowUploads,
  NODE_FLOW_UPLOAD_ACCEPT,
  nodeFlowUploadAccept,
  nodeFlowUploadType,
  waitWhile,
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

const upload = (name: string) => new File([name], name);

test("uploads retain the accepted target and never replace a changed one", () => {
  const uploads = createNodeFlowUploads();
  const target = createNodeFlowNode("image", { x: 0, y: 0 }, { id: "reference" });
  const input = { ownerId: "alice", projectId: "canvas", target, position: null };
  const file = upload("a");
  assert.ok(uploads.start(input, [file]));
  assert.equal(uploads.canApply(file, false, target), true);
  assert.equal(uploads.canApply(file, true, target), false);
  assert.equal(uploads.canApply(file, false), false);
  assert.equal(uploads.canApply(file, false, { ...target, type: "video" }), false);
  assert.equal(
    uploads.canApply(file, false, {
      ...target,
      media: { id: "replacement", url: "https://example.com/replacement.png" },
    }),
    false,
  );
});

test("queued files keep their own drop point; one node takes one replacement at a time", () => {
  const uploads = createNodeFlowUploads();
  const target = createNodeFlowNode("image", { x: 0, y: 0 }, { id: "reference" });
  const input = { ownerId: "alice", projectId: "canvas", target: null, position: { x: 10, y: 20 } };
  const [a, b, c, d] = ["a", "b", "c", "d"].map(upload);
  const first = uploads.start(input, [a, b]);
  assert.ok(first);
  assert.ok(uploads.start({ ...input, position: { x: 500, y: 20 } }, [c]));
  first.position = { x: 90, y: 20 };
  assert.deepEqual(uploads.find(b)?.position, { x: 90, y: 20 });
  assert.deepEqual(uploads.find(c)?.position, { x: 500, y: 20 });
  assert.equal(uploads.canApply(c, false), true);

  assert.ok(uploads.start({ ...input, target }, [d]));
  assert.equal(uploads.replacing("reference"), true);
  assert.equal(uploads.start({ ...input, target }, [upload("e")]), null);
  uploads.settle(d);
  assert.equal(uploads.replacing("reference"), false);
  assert.ok(uploads.start({ ...input, target }, [upload("e")]));
});

test("account/project changes and cancellation permanently drop the accepted files", () => {
  for (const stop of [
    (uploads: ReturnType<typeof createNodeFlowUploads>) => uploads.sync("bob", "canvas"),
    (uploads: ReturnType<typeof createNodeFlowUploads>) => uploads.sync(null, "canvas"),
    (uploads: ReturnType<typeof createNodeFlowUploads>) => uploads.sync("alice", "other"),
    (uploads: ReturnType<typeof createNodeFlowUploads>) => uploads.cancel(),
  ]) {
    const uploads = createNodeFlowUploads();
    const input = { ownerId: "alice", projectId: "canvas", target: null, position: null };
    const file = upload("a");
    assert.ok(uploads.start(input, [file]));
    uploads.sync("alice", "canvas");
    assert.equal(uploads.canApply(file, false), true);
    stop(uploads);
    uploads.sync("alice", "canvas");
    assert.equal(uploads.canApply(file, false), false);
    const next = upload("b");
    assert.ok(uploads.start(input, [next]));
    assert.equal(uploads.canApply(next, false), true);
  }
});

test("waits out a short lock, and gives up on one that stays", async () => {
  let locked = true;
  setTimeout(() => {
    locked = false;
  }, 20);
  assert.equal(await waitWhile(() => locked, 1_000, 5), true);
  assert.equal(await waitWhile(() => true, 20, 5), false);
});
