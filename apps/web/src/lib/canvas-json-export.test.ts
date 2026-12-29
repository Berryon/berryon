import assert from "node:assert/strict";
import test from "node:test";
import type { TLEditorSnapshot } from "tldraw";
import { exportCanvasJson } from "./canvas-json-export";

test("exports the editor snapshot under the project file name", async () => {
  const downloads: Array<{ blob: Blob; name: string }> = [];
  const snapshot = { document: { store: {} } } as TLEditorSnapshot;
  const result = exportCanvasJson({ getSnapshot: () => snapshot }, "project-1", (blob, name) =>
    downloads.push({ blob, name }),
  );

  assert.equal(result, "success");
  assert.equal(downloads.length, 1);
  assert.equal(downloads[0]?.name, "project-1.berryon.json");
  assert.equal(downloads[0]?.blob.type, "application/json");
  assert.deepEqual(JSON.parse((await downloads[0]?.blob.text()) ?? ""), snapshot);
});

test("reports a missing editor and a failed snapshot without downloading", () => {
  let downloads = 0;
  const download = () => {
    downloads += 1;
  };
  const broken = {
    getSnapshot: () => {
      throw new Error("snapshot failed");
    },
  };

  assert.equal(exportCanvasJson(null, "project-1", download), "unavailable");
  assert.equal(exportCanvasJson(broken, "project-1", download), "failed");
  assert.equal(downloads, 0);
});
