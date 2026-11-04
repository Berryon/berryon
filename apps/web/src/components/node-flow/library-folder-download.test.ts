import assert from "node:assert/strict";
import test from "node:test";
import JSZip from "jszip";
import {
  type LibraryFolderDownloadAsset,
  prepareLibraryFolderDownload,
} from "./library-folder-download";

const media = (id: string, title = "video"): LibraryFolderDownloadAsset => ({
  id,
  title,
  type: "video",
  r2Url: `https://example.test/${id}.mp4`,
});
const run = (
  assets: LibraryFolderDownloadAsset[],
  fetchBlob: (url: string) => Promise<Blob> = async () =>
    new Blob(["video"], { type: "video/mp4" }),
) =>
  prepareLibraryFolderDownload({
    folderName: "Folder",
    assets,
    fetchBlob,
    signal: new AbortController().signal,
  });

test("identical downloaded bytes deduplicate across different IDs, URLs and names to one direct file", async () => {
  let fetches = 0;
  const result = await run([media("a", "First"), media("b", "Different")], async () => {
    ++fetches;
    return new Blob(["identical bytes"], { type: "video/mp4" });
  });
  assert.equal(fetches, 2);
  assert.equal(result?.fileCount, 1);
  assert.equal(result?.fileName, "First.mp4");
  assert.equal(await result?.blob.text(), "identical bytes");
});

test("different content with matching names yields a flattened ZIP with collision-safe sanitized names", async () => {
  const result = await run(
    [media("a", "a/b.mp4"), media("b", "a\\b.mp4"), media("c", "A_B.mp4")],
    async (url) => new Blob([url], { type: "video/mp4" }),
  );
  assert.equal(result?.fileName, "Folder.zip");
  assert.equal(result?.fileCount, 3);
  const zip = await JSZip.loadAsync(await result!.blob.arrayBuffer());
  assert.deepEqual(Object.keys(zip.files), ["a_b.mp4", "a_b (2).mp4", "A_B (3).mp4"]);
  assert.ok(Object.values(zip.files).every((entry) => !entry.dir));
  assert.equal(await zip.file("a_b (2).mp4")?.async("string"), "https://example.test/b.mp4");
});

test("prompts are exported as UTF-8 text alongside media, including an empty prompt", async () => {
  const result = await run([
    media("a"),
    { id: "prompt", title: "创意/参考", type: "prompt", content: "月光海面\nHello" },
    { id: "empty", title: "Empty", type: "prompt", content: "" },
  ]);
  const zip = await JSZip.loadAsync(await result!.blob.arrayBuffer());
  assert.equal(await zip.file("创意_参考.txt")?.async("string"), "月光海面\nHello");
  assert.equal(await zip.file("Empty.txt")?.async("string"), "");
});

test("one failed fetch rejects the whole preparation rather than returning a partial archive", async () => {
  await assert.rejects(
    run([media("good"), media("bad")], async (url) => {
      if (url.includes("bad")) throw new Error("network failed");
      return new Blob([url]);
    }),
    /network failed/,
  );
});

test("missing prompt/media payloads and unsupported members fail rather than silently disappearing", async () => {
  for (const asset of [
    { id: "a", type: "image", title: "Missing" },
    { id: "b", type: "prompt", title: "Missing" },
    { id: "c", type: "unknown", title: "Unknown" },
  ])
    await assert.rejects(run([asset]));
});

test("empty subtrees return an explicit empty result", async () => {
  assert.equal(await run([]), null);
});

test("cancellation during a fetch rejects preparation even when the fetch itself completes", async () => {
  const abort = new AbortController();
  await assert.rejects(
    prepareLibraryFolderDownload({
      folderName: "Cancelled",
      assets: [media("a")],
      signal: abort.signal,
      fetchBlob: async () => {
        abort.abort();
        return new Blob(["late"]);
      },
    }),
    { name: "AbortError" },
  );
});
