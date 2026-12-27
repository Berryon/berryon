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
        sourceDuration: 3,
        trimStart: 0,
        trimEnd: 3,
        duration: 3,
        status: "succeeded",
        narration: "Hello",
        voiceoverUrl: "https://cdn.test/vo.mp3",
        voiceoverName: "Narration",
        shotSize: null,
        dialogue: "",
      },
    ],
    transition: "cut",
    totalSeconds: 3,
    audio: {
      ...NODE_FLOW_MUSIC_DEFAULTS,
      musicUrl: "https://cdn.test/theme.mp3",
      musicName: "Theme",
    },
    exportQuality: "1080p",
  };
}

test("capcut draft content parses with video, audio and text tracks", () => {
  const cut = buildNodeFlowEditorCut(planFixture());
  const draft = buildNodeFlowCapcutDraft(cut, { name: "My Film", modifiedAtSeconds: 123 });
  const content = JSON.parse(draft.draftContentJson) as Record<string, unknown>;
  assert.equal(content.name, "My Film");
  assert.equal(content.fps, 30);
  assert.equal(content.duration, 3_000_000);
  assert.equal((content.platform as Record<string, unknown>).app_source, "cc");
  const tracks = content.tracks as Array<Record<string, unknown>>;
  assert.deepEqual(
    tracks.map((track) => track.type),
    ["video", "text", "audio"],
  );
  const materials = content.materials as Record<string, Array<Record<string, unknown>>>;
  assert.equal(materials.videos.length, 1);
  assert.match(materials.videos[0]?.path as string, /^\.\//);
  assert.match(materials.videos[0]?.path as string, /\.mp4$/);
  assert.equal(materials.audios.length, 2);
  assert.equal(materials.texts.length, 1);
});

test("capcut segment timing is in microseconds and matches the cut frames", () => {
  const cut = buildNodeFlowEditorCut(planFixture());
  const draft = buildNodeFlowCapcutDraft(cut);
  const content = JSON.parse(draft.draftContentJson) as Record<string, unknown>;
  const videoTrack = (content.tracks as Array<Record<string, unknown>>).find(
    (track) => track.type === "video",
  );
  assert.ok(videoTrack);
  const segment = (videoTrack.segments as Array<Record<string, unknown>>)[0];
  const target = segment?.target_timerange as Record<string, number>;
  const source = segment?.source_timerange as Record<string, number>;
  assert.equal(target.start, 0);
  assert.equal(target.duration, 3_000_000);
  assert.equal(source.start, 0);
  assert.equal(source.duration, 3_000_000);
});

test("capcut text content uses UTF-16 byte offsets that survive emoji", () => {
  const plan = planFixture();
  plan.shots[0].narration = "😀 emoji";
  const cut = buildNodeFlowEditorCut(plan);
  const draft = buildNodeFlowCapcutDraft(cut);
  const content = JSON.parse(draft.draftContentJson) as Record<string, unknown>;
  const materials = content.materials as Record<string, Array<Record<string, unknown>>>;
  const textMaterial = materials.texts[0];
  const parsed = JSON.parse(textMaterial?.content as string) as {
    text: string;
    styles: Array<{ range: number[] }>;
  };
  assert.equal(parsed.text, "😀 emoji");
  assert.deepEqual(parsed.styles[0]?.range, [0, parsed.text.length * 2]);
});

test("capcut draft meta info mirrors the name and duration", () => {
  const cut = buildNodeFlowEditorCut(planFixture());
  const draft = buildNodeFlowCapcutDraft(cut, { name: "My Film", modifiedAtSeconds: 456 });
  const meta = JSON.parse(draft.draftMetaInfoJson) as Record<string, unknown>;
  assert.equal(meta.draft_name, "My Film");
  assert.equal(meta.tm_duration, 3_000_000);
  assert.equal(meta.tm_draft_modified, 456);
});
