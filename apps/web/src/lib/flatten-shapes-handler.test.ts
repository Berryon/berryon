import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { runInNewContext } from "node:vm";
import { transformSync } from "esbuild";

test("merge preserves sources on upload failure or concurrent edits and suppresses duplicate submissions", async () => {
  let revision = "original";
  let fail = true;
  let changeDuringUpload = false;
  let submissions = 0;
  const mutations: string[] = [];
  const group = { id: "shape:g", type: "group", parentId: "page:p", index: "a2" };
  const editor = {
    getShape: () => group,
    getShapeAncestors: () => [],
    getCurrentPageId: () => "page:p",
    markHistoryStoppingPoint: () => mutations.push("history"),
    run: (fn: () => void) => fn(),
    createAssets: () => mutations.push("asset"),
    createShape: () => mutations.push("image"),
    reparentShapes: (_ids: string[], parent: string, index: string) => {
      assert.equal(parent, "page:p");
      assert.equal(index, "a2");
    },
    deleteShapes: () => mutations.push("delete"),
    select: () => {},
  };
  const post = async () => {
    submissions++;
    await Promise.resolve();
    if (changeDuringUpload) revision = "edited";
    return {
      json: async () => ({ success: !fail, data: { uploadUrl: "upload", r2Url: "result" } }),
    };
  };
  const module = { exports: {} as { runFlattenShapes: (opts: unknown) => Promise<void> } };
  runInNewContext(
    transformSync(readFileSync(new URL("./flatten-shapes-handler.ts", import.meta.url), "utf8"), {
      loader: "ts",
      format: "cjs",
      target: "es2022",
    }).code,
    {
      module,
      File,
      Blob,
      require: (name: string) => {
        if (name === "tldraw")
          return {
            sortByIndex: () => 0,
            createShapeId: () => "shape:merged",
            AssetRecordType: { createId: () => "asset:merged" },
          };
        if (name.endsWith("/put-upload")) return { putUpload: async () => ({ ok: true }) };
        if (name.endsWith("/i18n")) return { i18n: { t: (key: string) => key } };
        if (name.endsWith("/api"))
          return {
            api: { api: { "ai-images": { presign: { $post: post, confirm: { $post: post } } } } },
          };
        if (name.includes("upload-error-message"))
          return { uploadErrorMessage: () => "upload failed" };
        if (name.includes("generation-binding"))
          return { sanitizeSerializableMeta: (meta: unknown) => meta };
        if (name.includes("canvas-layer-actions"))
          return {
            selectionRoots: (_e: unknown, ids: string[]) => ids,
            editableSiblings: () => true,
            preserveGroupRemainders: () => () => {},
          };
        if (name.includes("canvas-events"))
          return { requestCanvasSave: () => mutations.push("save") };
        if (name.includes("canvas-artwork-export"))
          return {
            artworkFingerprint: () => revision,
            renderArtwork: async () => ({
              blob: new Blob(["image"]),
              bbox: { x: 1, y: 2, w: 10, h: 10 },
              width: 10,
              height: 10,
              fingerprint: revision,
            }),
          };
        throw new Error(`Unexpected dependency: ${name}`);
      },
    },
  );
  const opts = { editor, shapes: [group], projectId: "project" };
  const merge = module.exports.runFlattenShapes;
  await assert.rejects(merge(opts), /upload failed/);
  assert.deepEqual(mutations, []);
  fail = false;
  changeDuringUpload = true;
  submissions = 0;
  const first = merge(opts);
  await merge(opts);
  await assert.rejects(first, /changedDuringMerge/);
  assert.equal(submissions, 2); // One presign and one confirm; the duplicate never submits.
  assert.deepEqual(mutations, []);
  changeDuringUpload = false;
  await merge(opts);
  assert.deepEqual(mutations, ["history", "asset", "image", "delete", "save"]);
});
