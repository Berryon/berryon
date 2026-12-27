import assert from "node:assert/strict";
import test from "node:test";
import { buildNodeFlowEditorCut } from "./node-flow-editor-cut";
import {
  buildNodeFlowEditorReadme,
  collectNodeFlowEditorAssets,
  exportNodeFlowEditorHandoff,
  NODE_FLOW_EDITOR_FCPXML_ZIP_FILE,
  type NodeFlowEditorHandoffDeps,
  type NodeFlowEditorHandoffReadme,
} from "./node-flow-editor-handoff";
import { NODE_FLOW_MUSIC_DEFAULTS, type NodeFlowTimelinePlan } from "./node-flow-timeline";

const readme: NodeFlowEditorHandoffReadme = {
  title: "Film",
  intro: "Intro",
  notes: "Notes",
  fade: "Fade simplified",
  ducking: "Ducking simplified",
  musicLoop: "Music loop note",
  captionsDefaultStyle: "Captions note",
  mediaList: "Media",
  relink: "Relink hint",
  capcutExperimental: "Experimental",
  capcutSuggestXml: "Try XML",
};

function planFixture(): NodeFlowTimelinePlan {
  return {
    shots: [
      {
        nodeId: "a",
        title: "Shot",
        mediaUrl: "https://cdn.test/a.mp4",
        sourceDuration: 3,
        trimStart: 0,
        trimEnd: 3,
        duration: 3,
        status: "succeeded",
        narration: "",
        voiceoverUrl: null,
        voiceoverName: null,
        shotSize: null,
        dialogue: "",
      },
    ],
    transition: "cut",
    totalSeconds: 3,
    audio: { ...NODE_FLOW_MUSIC_DEFAULTS },
    exportQuality: "1080p",
  };
}

function makeDeps(overrides: Partial<NodeFlowEditorHandoffDeps> = {}): {
  deps: NodeFlowEditorHandoffDeps;
  zipped: Array<{ fileName: string; blob: Blob }>;
} {
  const zipped: Array<{ fileName: string; blob: Blob }> = [];
  const deps: NodeFlowEditorHandoffDeps = {
    fetchBlob: async () => new Blob(["x"]),
    createZip: async (files) => {
      zipped.push(...files);
      return { blob: new Blob(["zip"]), fileName: NODE_FLOW_EDITOR_FCPXML_ZIP_FILE };
    },
    ...overrides,
  };
  return { deps, zipped };
}

test("fcpxml handoff zips media, project file and readme and returns the archive", async () => {
  const { deps, zipped } = makeDeps();
  const result = await exportNodeFlowEditorHandoff(planFixture(), "fcpxml", deps, { readme });
  assert.equal(result.fileName, NODE_FLOW_EDITOR_FCPXML_ZIP_FILE);
  assert.ok(result.blob.size > 0);
  const names = zipped.map((file) => file.fileName);
  assert.ok(names.includes("film.xml"));
  assert.ok(names.includes("README.txt"));
  assert.ok(names.includes("Shot.mp4"));
});

test("capcut handoff writes draft_content.json and draft_meta_info.json", async () => {
  const { deps, zipped } = makeDeps();
  await exportNodeFlowEditorHandoff(planFixture(), "capcut", deps, { readme });
  const names = zipped.map((file) => file.fileName);
  assert.ok(names.includes("draft_content.json"));
  assert.ok(names.includes("draft_meta_info.json"));
  assert.ok(names.includes("README.txt"));
});

test("missing media aborts the export with a clear message", async () => {
  const { deps, zipped } = makeDeps({ fetchBlob: async () => null });
  await assert.rejects(
    () => exportNodeFlowEditorHandoff(planFixture(), "fcpxml", deps, { readme }),
    /could not download Shot\.mp4/,
  );
  assert.equal(zipped.length, 0);
});

test("aborting throws an AbortError before zipping", async () => {
  const controller = new AbortController();
  const { deps, zipped } = makeDeps({
    fetchBlob: async (_url, signal) => {
      signal?.throwIfAborted();
      return new Blob(["x"]);
    },
  });
  controller.abort();
  await assert.rejects(
    () =>
      exportNodeFlowEditorHandoff(planFixture(), "fcpxml", deps, {
        readme,
        signal: controller.signal,
      }),
    (error: unknown) => (error as DOMException).name === "AbortError",
  );
  assert.equal(zipped.length, 0);
});

test("resolveUrl is applied to each media asset", async () => {
  const seen: string[] = [];
  const { deps } = makeDeps({
    fetchBlob: async (url) => {
      seen.push(url);
      return new Blob(["x"]);
    },
    resolveUrl: (url) => `https://origin.example${url.startsWith("/") ? url : ""}`,
  });
  await exportNodeFlowEditorHandoff(planFixture(), "fcpxml", deps, { readme });
  assert.ok(seen.includes("https://origin.example"));
});

test("collectNodeFlowEditorAssets deduplicates shared media urls", () => {
  const plan = planFixture();
  plan.shots.push({ ...plan.shots[0]!, nodeId: "b", title: "Shot B" });
  const cut = buildNodeFlowEditorCut(plan);
  assert.equal(cut.clips.length, 2);
  assert.equal(collectNodeFlowEditorAssets(cut).length, 1);
});

test("readme lists simplifications and media files", () => {
  const cut = buildNodeFlowEditorCut(planFixture());
  const text = buildNodeFlowEditorReadme(cut, "capcut", readme);
  assert.match(text, /Experimental/);
  assert.match(text, /Shot\.mp4/);
});
