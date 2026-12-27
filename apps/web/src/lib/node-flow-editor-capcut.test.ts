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
    sounds: new Map([
      ["https://cdn.test/vo.mp3", { seconds: 1, channels: 1 }],
      ["https://cdn.test/theme.mp3", { seconds: 4, channels: 1 }],
    ]),
  });
  const draft = buildNodeFlowCapcutDraft(cut, { name: "My Film", now: 123 });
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
  const draft = buildNodeFlowCapcutDraft(cut, { name: "My Film", now: 456 });
  const meta = JSON.parse(draft.draftMetaInfoJson) as Record<string, unknown>;
  assert.equal(meta.draft_name, "My Film");
  assert.equal(meta.tm_duration, 3_000_000);
  assert.equal(meta.tm_draft_modified, 456_000);
});

test("capcut materials point into the draft folder with their own size", () => {
  const plan = planFixture();
  plan.shots.push({ ...plan.shots[0]!, nodeId: "b", title: "Tall", width: 720, height: 1280 });
  plan.shots[1]!.mediaUrl = "https://cdn.test/b.mp4";
  const content = JSON.parse(
    buildNodeFlowCapcutDraft(buildNodeFlowEditorCut(plan)).draftContentJson,
  );
  const [wide, tall] = content.materials.videos;
  assert.equal(
    wide.path,
    "##_draftpath_placeholder_0E685133-18CE-45ED-8CB8-2904A212EC80_##/Opening.mp4",
  );
  assert.deepEqual([wide.width, wide.height, tall.width, tall.height], [1920, 1080, 720, 1280]);
});

test("every capcut segment references an existing material and speed, and drafts never share ids", () => {
  const cut = buildNodeFlowEditorCut(planFixture());
  const drafts = [0, 1].map(() => {
    const draft = buildNodeFlowCapcutDraft(cut);
    return {
      content: JSON.parse(draft.draftContentJson),
      meta: JSON.parse(draft.draftMetaInfoJson),
    };
  });
  const [first, second] = drafts;
  const { videos, audios, texts, speeds } = first!.content.materials;
  const materials = new Set([...videos, ...audios, ...texts].map(({ id }) => id));
  const speedIds = new Set(speeds.map(({ id }: { id: string }) => id));
  const segments = first!.content.tracks.flatMap(
    (track: { segments: { material_id: string; extra_material_refs: string[] }[] }) =>
      track.segments,
  );
  assert.equal(segments.length, 4);
  assert.equal(speedIds.size, segments.length);
  for (const segment of segments) {
    assert.ok(materials.has(segment.material_id));
    assert.ok(speedIds.has(segment.extra_material_refs[0]));
  }
  assert.equal(first!.content.id, first!.meta.draft_id);
  assert.notEqual(first!.meta.draft_id, second!.meta.draft_id);
});
