import assert from "node:assert/strict";
import test from "node:test";
import { buildNodeFlowCapcutDraft } from "./node-flow-editor-capcut";
import { buildNodeFlowEditorCut } from "./node-flow-editor-cut";
import { NODE_FLOW_MUSIC_DEFAULTS, type NodeFlowTimelinePlan } from "./node-flow-timeline";

function planFixture(): NodeFlowTimelinePlan {
  return {
    shots: [
      {
        nodeId: "a",
        title: "Opening",
        mediaUrl: "https://cdn.test/a.mp4",
        sourceDuration: 5,
        trimStart: 0,
        trimEnd: 3,
        duration: 3,
        status: "succeeded",
        narration: "Hello",
        voiceoverUrl: "https://cdn.test/vo.mp3",
        voiceoverName: "Narration",
        shotSize: null,
        dialogue: "",
        width: 1920,
        height: 1080,
      },
    ],
    transition: "cut",
    totalSeconds: 3,
    audio: {
      ...NODE_FLOW_MUSIC_DEFAULTS,
      musicUrl: "https://cdn.test/theme.mp3",
      musicName: "Theme",
      shotAudioVolume: 0.5,
      musicVolume: 0.35,
    },
    exportQuality: "1080p",
  };
}

test("capcut puts music and voiceovers on separate audio tracks", () => {
  const cut = buildNodeFlowEditorCut(planFixture(), {
    mediaDurations: new Map([
      ["https://cdn.test/vo.mp3", 1],
      ["https://cdn.test/theme.mp3", 4],
    ]),
  });
  const draft = buildNodeFlowCapcutDraft(cut, { name: "My Film", modifiedAtSeconds: 123 });
  const content = JSON.parse(draft.draftContentJson) as Record<string, unknown>;
  const audioTracks = (content.tracks as Array<Record<string, unknown>>).filter(
    (track) => track.type === "audio",
  );
  assert.equal(audioTracks.length, 2);
  const musicSegments = audioTracks[0]?.segments as Array<Record<string, unknown>>;
  const voiceoverSegments = audioTracks[1]?.segments as Array<Record<string, unknown>>;
  assert.equal(musicSegments.length, 1);
  assert.equal(voiceoverSegments.length, 1);
});

test("capcut video segments carry the shot audio volume", () => {
  const cut = buildNodeFlowEditorCut(planFixture());
  const draft = buildNodeFlowCapcutDraft(cut);
  const content = JSON.parse(draft.draftContentJson) as Record<string, unknown>;
  const videoTrack = (content.tracks as Array<Record<string, unknown>>).find(
    (track) => track.type === "video",
  );
  assert.ok(videoTrack);
  const segment = (videoTrack.segments as Array<Record<string, unknown>>)[0];
  assert.equal(segment?.volume, 0.5);
});

test("capcut canvas ratio and size follow the resolved aspect ratio", () => {
  const plan = planFixture();
  plan.shots[0]!.width = 720;
  plan.shots[0]!.height = 1280;
  const cut = buildNodeFlowEditorCut(plan);
  const draft = buildNodeFlowCapcutDraft(cut);
  const content = JSON.parse(draft.draftContentJson) as Record<string, unknown>;
  const canvas = content.canvas_config as Record<string, unknown>;
  assert.equal(canvas.ratio, "9:16");
  assert.equal(canvas.width, 1080);
  assert.equal(canvas.height, 1920);
});

test("capcut material duration is the full source duration, not the trimmed extent", () => {
  const cut = buildNodeFlowEditorCut(planFixture());
  const draft = buildNodeFlowCapcutDraft(cut);
  const content = JSON.parse(draft.draftContentJson) as Record<string, unknown>;
  const materials = content.materials as Record<string, Array<Record<string, unknown>>>;
  const videoMaterial = materials.videos[0];
  assert.equal(videoMaterial?.duration, 5_000_000);
});

test("capcut text style range uses code-unit length and covers CJK and emoji", () => {
  const plan = planFixture();
  plan.shots[0]!.narration = "你好 😀";
  const cut = buildNodeFlowEditorCut(plan);
  const draft = buildNodeFlowCapcutDraft(cut);
  const content = JSON.parse(draft.draftContentJson) as Record<string, unknown>;
  const materials = content.materials as Record<string, Array<Record<string, unknown>>>;
  const textMaterial = materials.texts[0];
  const parsed = JSON.parse(textMaterial?.content as string) as {
    text: string;
    styles: Array<{ range: number[] }>;
  };
  assert.equal(parsed.text, "你好 😀");
  assert.deepEqual(parsed.styles[0]?.range, [0, parsed.text.length]);
});

test("capcut draft meta info mirrors the name and duration", () => {
  const cut = buildNodeFlowEditorCut(planFixture());
  const draft = buildNodeFlowCapcutDraft(cut, { name: "My Film", modifiedAtSeconds: 456 });
  const meta = JSON.parse(draft.draftMetaInfoJson) as Record<string, unknown>;
  assert.equal(meta.draft_name, "My Film");
  assert.equal(meta.tm_duration, 3_000_000);
  assert.equal(meta.tm_draft_modified, 456);
});
