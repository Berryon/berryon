import assert from "node:assert/strict";
import test from "node:test";
import { buildNodeFlowEditorCut } from "./node-flow-editor-cut";
import {
  buildNodeFlowEditorReadme,
  collectNodeFlowEditorAssets,
  exportNodeFlowEditorHandoff,
  NODE_FLOW_EDITOR_FCPXML_ZIP_FILE,
  type NodeFlowEditorHandoffDeps,
  NodeFlowEditorHandoffError,
  type NodeFlowEditorHandoffReadme,
} from "./node-flow-editor-handoff";
import { NODE_FLOW_MUSIC_DEFAULTS, type NodeFlowTimelinePlan } from "./node-flow-timeline";

const readme: NodeFlowEditorHandoffReadme = {
  title: "Film",
  intro: "Intro",
  notes: "Notes",
  fade: "Fade simplified",
  ducking: "Ducking simplified",
  captionsDefaultStyle: "Captions note",
  mediaList: "Media",
  relink: "Relink hint",
  capcutFolder: "Drafts folder",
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
    fetchBlob: async (url) => new Blob([url]),
    readSound: async () => ({ seconds: 1.5, channels: 2 }),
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

test("missing media aborts with a typed error carrying the file name", async () => {
  const { deps } = makeDeps({ fetchBlob: async () => null });
  await assert.rejects(
    () => exportNodeFlowEditorHandoff(planFixture(), "fcpxml", deps, { readme }),
    (error: unknown) =>
      error instanceof NodeFlowEditorHandoffError &&
      error.code === "media-download-failed" &&
      error.fileName === "Shot.mp4",
  );
});

test("no generated shots aborts with a typed no-shots error", async () => {
  const plan = planFixture();
  plan.shots[0]!.mediaUrl = null;
  const { deps } = makeDeps();
  await assert.rejects(
    () => exportNodeFlowEditorHandoff(plan, "fcpxml", deps, { readme }),
    (error: unknown) => error instanceof NodeFlowEditorHandoffError && error.code === "no-shots",
  );
});

test("unreadable audio aborts with a typed media-duration-failed error", async () => {
  const plan = planFixture();
  plan.shots[0]!.voiceoverUrl = "https://cdn.test/vo.mp3";
  const { deps } = makeDeps({ readSound: async () => null });
  await assert.rejects(
    () => exportNodeFlowEditorHandoff(plan, "fcpxml", deps, { readme }),
    (error: unknown) =>
      error instanceof NodeFlowEditorHandoffError && error.code === "media-duration-failed",
  );
});

test("probed audio durations flow into the export", async () => {
  const plan = planFixture();
  plan.audio = {
    ...NODE_FLOW_MUSIC_DEFAULTS,
    musicUrl: "https://cdn.test/theme.mp3",
    musicName: "Theme",
  };
  const { deps, zipped } = makeDeps();
  await exportNodeFlowEditorHandoff(plan, "capcut", deps, { readme });
  const draftFile = zipped.find((file) => file.fileName === "draft_content.json");
  assert.ok(draftFile);
  const content = JSON.parse(await draftFile.blob.text()) as Record<string, unknown>;
  const musicTrack = (content.tracks as Array<Record<string, unknown>>).find(
    (track) => track.type === "audio",
  );
  assert.ok(musicTrack);
  assert.equal((musicTrack.segments as unknown[]).length, 2);
});

test("a silent shot exports without a sound clip and media is downloaded once", async () => {
  const fetched: string[] = [];
  const { deps, zipped } = makeDeps({
    fetchBlob: async (url) => {
      fetched.push(url);
      return new Blob([url]);
    },
    readSound: async () => null,
  });
  await exportNodeFlowEditorHandoff(planFixture(), "fcpxml", deps, { readme });
  assert.deepEqual(fetched, ["https://cdn.test/a.mp4"]);
  const xml = await zipped.find((file) => file.fileName === "film.xml")!.blob.text();
  assert.match(xml, /<clipitem id="clip-1">/);
  assert.doesNotMatch(xml, /shotaudio/);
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
  assert.match(text, /Drafts folder/);
  assert.match(text, /Shot\.mp4/);
});
