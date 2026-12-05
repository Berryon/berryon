import assert from "node:assert/strict";
import test from "node:test";
import {
  createNodeFlowDocument,
  type NodeFlowDocument,
  type NodeFlowNode,
  type NodeFlowRunRecord,
} from "@repo/shared";
import JSZip from "jszip";
import { createNodeFlowNode, createNodeFlowRun } from "./node-flow.ts";
import {
  createNodeFlowZip,
  downloadNodeFlowTargets,
  getNodeFlowDownloadTargets,
} from "./node-flow-download.ts";
import {
  NODE_FLOW_DOWNLOAD_ZIP_FILE_NAME,
  type NodeFlowDownloadDeps,
  type NodeFlowDownloadProgress,
  type NodeFlowDownloadTarget,
} from "./node-flow-download-types.ts";

const PROJECT_ID = "11111111-1111-4111-8111-111111111111";

function mediaNode(
  id: string,
  type: "image" | "video",
  mediaId: string,
  url: string,
  title = "",
): NodeFlowNode {
  return createNodeFlowNode(
    type,
    { x: 0, y: 0 },
    {
      id,
      title,
      prompt: `${id} prompt`,
      media: { id: mediaId, url },
    },
  );
}

function emptyDocument(...nodes: NodeFlowNode[]): NodeFlowDocument {
  const document = createNodeFlowDocument();
  for (const node of nodes) document.nodes.push(node);
  return document;
}

function addRun(document: NodeFlowDocument, nodeId: string, status: NodeFlowRunRecord["status"]) {
  document.runs.push({ ...createNodeFlowRun(document, nodeId, PROJECT_ID), status });
}

function makeTarget(
  id: string,
  overrides: Partial<NodeFlowDownloadTarget> = {},
): NodeFlowDownloadTarget {
  return {
    nodeId: `node-${id}`,
    mediaId: `media-${id}`,
    url: `https://cdn.test/${id}.png`,
    type: "image",
    title: id,
    fileName: `${id}.png`,
    ...overrides,
  };
}

interface DownloadHarness {
  deps: NodeFlowDownloadDeps;
  fetchCalls: { url: string; signal: AbortSignal | undefined }[];
  saved: { blob: Blob; fileName: string }[];
  zipCalls: { fileName: string; blob: Blob }[][];
}

function createHarness(overrides: Partial<NodeFlowDownloadDeps> = {}): DownloadHarness {
  const fetchCalls: DownloadHarness["fetchCalls"] = [];
  const saved: DownloadHarness["saved"] = [];
  const zipCalls: DownloadHarness["zipCalls"] = [];
  const fetchBlob =
    overrides.fetchBlob ??
    (async (url: string) => new Blob([`bytes:${url}`], { type: "application/octet-stream" }));
  const createZip =
    overrides.createZip ??
    ((files: readonly { fileName: string; blob: Blob }[]) => createNodeFlowZip(files));
  const deps: NodeFlowDownloadDeps = {
    saveBlob: (blob, fileName) => {
      saved.push({ blob, fileName });
    },
    ...overrides,
    fetchBlob: async (url, signal) => {
      fetchCalls.push({ url, signal });
      return fetchBlob(url, signal);
    },
    createZip: async (files) => {
      zipCalls.push([...files]);
      return createZip(files);
    },
  };
  return { deps, fetchCalls, saved, zipCalls };
}

function assertAbort(error: unknown) {
  assert.equal((error as Error | undefined)?.name, "AbortError");
  return true;
}

test("targets keep caller order, include audio, and skip missing/text/empty-media nodes", () => {
  const document = emptyDocument(
    mediaNode("video-b", "video", "m-video", "https://cdn.test/clip.mp4", "My Video"),
    createNodeFlowNode("text", { x: 0, y: 0 }, { id: "text-1", title: "Notes" }),
    createNodeFlowNode("image", { x: 0, y: 0 }, { id: "image-empty", title: "Empty" }),
    createNodeFlowNode(
      "audio",
      { x: 0, y: 0 },
      {
        id: "audio-1",
        title: "Track",
        media: { id: "m-audio", url: "https://cdn.test/song.mp3" },
      },
    ),
    mediaNode("image-a", "image", "m-image", "https://cdn.test/pic.png", "My Image"),
  );
  const targets = getNodeFlowDownloadTargets(document, [
    "missing",
    "image-empty",
    "text-1",
    "audio-1",
    "video-b",
    "image-a",
    "video-b",
  ]);
  assert.deepEqual(targets, [
    {
      nodeId: "audio-1",
      mediaId: "m-audio",
      url: "https://cdn.test/song.mp3",
      type: "audio",
      title: "Track",
      fileName: "Track.mp3",
    },
    {
      nodeId: "video-b",
      mediaId: "m-video",
      url: "https://cdn.test/clip.mp4",
      type: "video",
      title: "My Video",
      fileName: "My Video.mp4",
    },
    {
      nodeId: "image-a",
      mediaId: "m-image",
      url: "https://cdn.test/pic.png",
      type: "image",
      title: "My Image",
      fileName: "My Image.png",
    },
  ]);
});

test("nodes with an active run are skipped; finished, failed and cancelled nodes stay", () => {
  for (const status of ["submitting", "unknown", "queued", "running"] as const) {
    const document = emptyDocument(
      mediaNode("node", "image", "media", "https://cdn.test/pic.png", "Shot"),
    );
    addRun(document, "node", status);
    assert.deepEqual(getNodeFlowDownloadTargets(document, ["node"]), []);
  }
  for (const status of ["succeeded", "failed", "cancelled"] as const) {
    const document = emptyDocument(
      mediaNode("node", "image", "media", "https://cdn.test/pic.png", "Shot"),
    );
    addRun(document, "node", status);
    assert.equal(getNodeFlowDownloadTargets(document, ["node"]).length, 1);
  }
});

test("duplicate media ids keep the first target in caller order", () => {
  const document = emptyDocument(
    mediaNode("first", "image", "shared-media", "https://cdn.test/first.png", "First"),
    mediaNode("second", "image", "shared-media", "https://cdn.test/second.png", "Second"),
  );
  const targets = getNodeFlowDownloadTargets(document, ["second", "first"]);
  assert.equal(targets.length, 1);
  assert.equal(targets[0]?.nodeId, "second");
  assert.equal(targets[0]?.fileName, "Second.png");
});

test("file names sanitize unsafe titles, derive extensions and avoid collisions", () => {
  const document = emptyDocument(
    mediaNode("p1", "image", "m1", "https://cdn.test/a/b.png", 'A/B\\C:D*E?F"G<H>I|J'),
    mediaNode("p2", "image", "m2", "https://cdn.test/pic.WEBP?token=1#frag", "Shot.png"),
    mediaNode("p3", "video", "m3", "https://cdn.test/no-extension", "   "),
    mediaNode("p4", "image", "m4", "data:image/jpeg;base64,AAAA", "Data photo"),
    mediaNode("p5", "image", "m5", "https://cdn.test/x.png", "Shot"),
    mediaNode("p6", "image", "m6", "https://cdn.test/y.png", "shot"),
    mediaNode("p7", "image", "m7", "https://cdn.test/z.png", "///"),
    mediaNode("p8", "video", "m8", "https://cdn.test/movie.mov", "Line\nBreak\u0000Tab\t"),
  );
  const targets = getNodeFlowDownloadTargets(document, [
    "p1",
    "p2",
    "p3",
    "p4",
    "p5",
    "p6",
    "p7",
    "p8",
  ]);
  assert.deepEqual(
    targets.map((target) => target.fileName),
    [
      "A_B_C_D_E_F_G_H_I_J.png",
      "Shot.webp",
      "video-3.mp4",
      "Data photo.jpeg",
      "Shot.png",
      "shot-2.png",
      "image-7.png",
      "Line_Break_Tab.mov",
    ],
  );
});

test("long and dotted titles are truncated to 80 characters only when the suffix is a media type", () => {
  const document = emptyDocument(
    mediaNode("long", "image", "m1", "https://cdn.test/x.png", "x".repeat(200)),
    mediaNode("dotted", "image", "m2", "https://cdn.test/y.png", "My.Project"),
    mediaNode("suffix", "image", "m3", "https://cdn.test/z.png", "Holiday.PNG"),
  );
  const targets = getNodeFlowDownloadTargets(document, ["long", "dotted", "suffix"]);
  assert.deepEqual(
    targets.map((target) => target.fileName),
    [`${"x".repeat(80)}.png`, "My.Project.png", "Holiday.png"],
  );
  assert.equal(targets[0]?.title, "x".repeat(200));
});

test("zero targets resolve without touching dependencies", async () => {
  const harness = createHarness();
  const progress: NodeFlowDownloadProgress[] = [];
  const result = await downloadNodeFlowTargets([], harness.deps, {
    onProgress: (entry) => progress.push(entry),
  });
  assert.deepEqual(result, { downloaded: 0, failed: 0 });
  assert.deepEqual(harness.fetchCalls, []);
  assert.deepEqual(harness.saved, []);
  assert.deepEqual(progress, []);
});

test("a single target downloads directly without creating a ZIP", async () => {
  const harness = createHarness();
  const progress: NodeFlowDownloadProgress[] = [];
  const controller = new AbortController();
  const result = await downloadNodeFlowTargets([makeTarget("one")], harness.deps, {
    onProgress: (entry) => progress.push(entry),
    signal: controller.signal,
  });
  assert.deepEqual(result, { downloaded: 1, failed: 0 });
  assert.equal(harness.fetchCalls.length, 1);
  assert.equal(harness.fetchCalls[0]?.url, "https://cdn.test/one.png");
  assert.equal(harness.fetchCalls[0]?.signal, controller.signal);
  assert.equal(harness.zipCalls.length, 0);
  assert.equal(harness.saved.length, 1);
  assert.equal(harness.saved[0]?.fileName, "one.png");
  assert.equal(await harness.saved[0]?.blob.text(), "bytes:https://cdn.test/one.png");
  assert.deepEqual(progress, [{ completed: 1, total: 1 }]);
});

test("a failed single fetch is reported as failed without saving", async () => {
  const harness = createHarness({
    fetchBlob: async () => {
      throw new Error("network failed");
    },
  });
  const progress: NodeFlowDownloadProgress[] = [];
  const result = await downloadNodeFlowTargets([makeTarget("one")], harness.deps, {
    onProgress: (entry) => progress.push(entry),
  });
  assert.deepEqual(result, { downloaded: 0, failed: 1 });
  assert.equal(harness.saved.length, 0);
  assert.deepEqual(progress, [{ completed: 1, total: 1 }]);
});

test("multiple targets fetch sequentially then save one ZIP with the successful files", async () => {
  const harness = createHarness();
  const progress: NodeFlowDownloadProgress[] = [];
  const controller = new AbortController();
  const targets = [makeTarget("a"), makeTarget("b"), makeTarget("c")];
  const snapshot = structuredClone(targets);
  const result = await downloadNodeFlowTargets(targets, harness.deps, {
    onProgress: (entry) => progress.push(entry),
    signal: controller.signal,
  });
  assert.deepEqual(result, { downloaded: 3, failed: 0 });
  assert.deepEqual(
    harness.fetchCalls.map((call) => call.url),
    targets.map((target) => target.url),
  );
  assert.ok(harness.fetchCalls.every((call) => call.signal === controller.signal));
  assert.equal(harness.zipCalls.length, 1);
  assert.deepEqual(
    harness.zipCalls[0]?.map((file) => file.fileName),
    ["a.png", "b.png", "c.png"],
  );
  assert.equal(harness.saved.length, 1);
  assert.equal(harness.saved[0]?.fileName, NODE_FLOW_DOWNLOAD_ZIP_FILE_NAME);
  const zip = await JSZip.loadAsync(await harness.saved[0]!.blob.arrayBuffer());
  assert.deepEqual(Object.keys(zip.files), ["a.png", "b.png", "c.png"]);
  assert.equal(await zip.file("b.png")?.async("string"), "bytes:https://cdn.test/b.png");
  assert.deepEqual(progress, [
    { completed: 1, total: 3 },
    { completed: 2, total: 3 },
    { completed: 3, total: 3 },
  ]);
  assert.deepEqual(targets, snapshot);
});

test("partial fetch failures are counted and the ZIP still contains the successes", async () => {
  const harness = createHarness({
    fetchBlob: async (url) => {
      if (url.includes("/bad.")) throw new Error("boom");
      return new Blob([`bytes:${url}`], { type: "application/octet-stream" });
    },
  });
  const progress: NodeFlowDownloadProgress[] = [];
  const result = await downloadNodeFlowTargets(
    [makeTarget("a"), makeTarget("bad"), makeTarget("c")],
    harness.deps,
    { onProgress: (entry) => progress.push(entry) },
  );
  assert.deepEqual(result, { downloaded: 2, failed: 1 });
  assert.equal(harness.fetchCalls.length, 3);
  assert.equal(harness.saved.length, 1);
  const zip = await JSZip.loadAsync(await harness.saved[0]!.blob.arrayBuffer());
  assert.deepEqual(Object.keys(zip.files), ["a.png", "c.png"]);
  assert.deepEqual(progress, [
    { completed: 1, total: 3 },
    { completed: 2, total: 3 },
    { completed: 3, total: 3 },
  ]);
});

test("when every fetch fails no ZIP is created or saved", async () => {
  const harness = createHarness({
    fetchBlob: async () => {
      throw new Error("offline");
    },
  });
  const progress: NodeFlowDownloadProgress[] = [];
  const result = await downloadNodeFlowTargets([makeTarget("a"), makeTarget("b")], harness.deps, {
    onProgress: (entry) => progress.push(entry),
  });
  assert.deepEqual(result, { downloaded: 0, failed: 2 });
  assert.deepEqual(harness.fetchCalls.length, 2);
  assert.equal(harness.saved.length, 0);
  assert.deepEqual(progress, [
    { completed: 1, total: 2 },
    { completed: 2, total: 2 },
  ]);
});

test("a ZIP creation failure rejects the download without saving", async () => {
  const harness = createHarness({
    createZip: async () => {
      throw new Error("zip failed");
    },
  });
  await assert.rejects(
    downloadNodeFlowTargets([makeTarget("a"), makeTarget("b")], harness.deps),
    /zip failed/,
  );
  assert.equal(harness.saved.length, 0);
});

test("an already aborted signal rejects before any fetch or save", async () => {
  const controller = new AbortController();
  controller.abort();
  const harness = createHarness();
  await assert.rejects(
    downloadNodeFlowTargets([makeTarget("a"), makeTarget("b")], harness.deps, {
      signal: controller.signal,
    }),
    assertAbort,
  );
  assert.deepEqual(harness.fetchCalls, []);
  assert.equal(harness.saved.length, 0);
});

test("aborting during a fetch stops the batch and never saves", async () => {
  const controller = new AbortController();
  const progress: NodeFlowDownloadProgress[] = [];
  const harness = createHarness({
    fetchBlob: async (url) => {
      if (url.includes("/b.")) {
        controller.abort();
        throw new DOMException("aborted", "AbortError");
      }
      return new Blob(["ok"]);
    },
  });
  await assert.rejects(
    downloadNodeFlowTargets([makeTarget("a"), makeTarget("b"), makeTarget("c")], harness.deps, {
      signal: controller.signal,
      onProgress: (entry) => progress.push(entry),
    }),
    assertAbort,
  );
  assert.equal(harness.saved.length, 0);
  assert.deepEqual(progress, [{ completed: 1, total: 3 }]);
});

test("aborting after the final fetch prevents ZIP creation and saving", async () => {
  const controller = new AbortController();
  const harness = createHarness();
  await assert.rejects(
    downloadNodeFlowTargets([makeTarget("a"), makeTarget("b")], harness.deps, {
      signal: controller.signal,
      onProgress: (entry) => {
        if (entry.completed === entry.total) controller.abort();
      },
    }),
    assertAbort,
  );
  assert.equal(harness.fetchCalls.length, 2);
  assert.equal(harness.zipCalls.length, 0);
  assert.equal(harness.saved.length, 0);
});

test("createNodeFlowZip builds a flat archive with the frozen file name", async () => {
  const result = await createNodeFlowZip([
    { fileName: "first.txt", blob: new Blob(["alpha"], { type: "text/plain" }) },
    { fileName: "second.png", blob: new Blob(["beta"], { type: "image/png" }) },
  ]);
  assert.equal(result.fileName, NODE_FLOW_DOWNLOAD_ZIP_FILE_NAME);
  assert.equal(NODE_FLOW_DOWNLOAD_ZIP_FILE_NAME, "berryon-flow-assets.zip");
  const zip = await JSZip.loadAsync(await result.blob.arrayBuffer());
  assert.deepEqual(Object.keys(zip.files), ["first.txt", "second.png"]);
  assert.equal(await zip.file("first.txt")?.async("string"), "alpha");
  assert.equal(await zip.file("second.png")?.async("string"), "beta");
});
