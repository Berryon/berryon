import assert from "node:assert/strict";
import test from "node:test";
import { buildNodeFlowEditorCut, secondsToFrames } from "./node-flow-editor-cut";
import {
  NODE_FLOW_MUSIC_DEFAULTS,
  type NodeFlowTimelinePlan,
  type NodeFlowTimelineShotPlan,
} from "./node-flow-timeline";

function shot(
  nodeId: string,
  options: {
    trimStart?: number;
    trimEnd?: number;
    narration?: string;
    voiceoverUrl?: string | null;
    title?: string;
  } = {},
): NodeFlowTimelineShotPlan {
  const trimStart = options.trimStart ?? 0;
  const trimEnd = options.trimEnd ?? 5;
  return {
    nodeId,
    title: options.title ?? `Shot ${nodeId}`,
    mediaUrl: `https://cdn.test/${nodeId}.mp4`,
    sourceDuration: trimEnd,
    trimStart,
    trimEnd,
    duration: trimEnd - trimStart,
    status: "succeeded",
    narration: options.narration ?? "",
    voiceoverUrl: options.voiceoverUrl ?? null,
    voiceoverName: null,
    shotSize: null,
    dialogue: "",
  };
}

function plan(
  shots: NodeFlowTimelineShotPlan[],
  transition: NodeFlowTimelinePlan["transition"] = "cut",
): NodeFlowTimelinePlan {
  return {
    shots,
    transition,
    totalSeconds: shots.reduce((total, entry) => total + Math.max(0, entry.duration), 0),
    audio: { ...NODE_FLOW_MUSIC_DEFAULTS },
    exportQuality: "1080p",
  };
}

test("a media-less shot is dropped and does not affect the frame total", () => {
  const withEmpty = {
    ...shot("a"),
    mediaUrl: null as string | null,
  };
  const cut = buildNodeFlowEditorCut(plan([withEmpty, shot("b", { trimEnd: 2 })]));
  assert.equal(cut.clips.length, 1);
  assert.equal(cut.clips[0]?.nodeId, "b");
  assert.equal(cut.totalFrames, secondsToFrames(2));
});

test("exact 30fps timing is contiguous and drift-free", () => {
  const cut = buildNodeFlowEditorCut(
    plan([
      shot("a", { trimStart: 0, trimEnd: 3 }),
      shot("b", { trimStart: 0.333, trimEnd: 2.666 }),
      shot("c", { trimStart: 1, trimEnd: 4.5 }),
    ]),
  );
  assert.equal(cut.totalFrames, secondsToFrames(3 + 2.333 + 3.5));
  let expectedStart = 0;
  for (const clip of cut.clips) {
    assert.equal(clip.timelineInFrames, expectedStart);
    assert.equal(
      clip.sourceOutFrames - clip.sourceInFrames,
      clip.timelineOutFrames - clip.timelineInFrames,
    );
    expectedStart = clip.timelineOutFrames;
  }
  assert.equal(expectedStart, cut.totalFrames);
});

test("voiceover and music are emitted as audio clips with relative file names", () => {
  const cut = buildNodeFlowEditorCut(
    plan([shot("a", { trimEnd: 4, voiceoverUrl: "https://cdn.test/vo.mp3" })], "cut"),
  );
  assert.equal(cut.audio.filter((entry) => entry.kind === "voiceover").length, 1);
  assert.equal(cut.audio[0]?.fileName, "voiceover-1.mp3");
  assert.ok(!cut.audio.some((entry) => entry.kind === "music"));
});

test("file names are unique and safe across shared media", () => {
  const first = shot("a", { trimEnd: 3, title: "bad/name: emoji 😀" });
  const second = shot("b", { trimEnd: 3, title: "bad/name: emoji 😀" });
  second.mediaUrl = first.mediaUrl;
  const cut = buildNodeFlowEditorCut(plan([first, second]));
  assert.equal(cut.clips.length, 2);
  assert.equal(cut.clips[0]?.fileName, cut.clips[1]?.fileName);
  assert.doesNotMatch(cut.clips[0]?.fileName ?? "", /[<>:"/\\|?*]/);
});

test("captions derive from narration with frame-quantized windows", () => {
  const cut = buildNodeFlowEditorCut(plan([shot("a", { trimEnd: 3, narration: "Hello world" })]));
  assert.equal(cut.captions.length, 1);
  const caption = cut.captions[0];
  assert.ok(caption);
  assert.equal(caption.text, "Hello world");
  assert.ok(caption.endFrames > caption.startFrames);
  assert.ok(cut.simplifications.includes("captions-default-style"));
});

test("fade transition is recorded as a simplification", () => {
  const cut = buildNodeFlowEditorCut(plan([shot("a", { trimEnd: 3 })], "fade"));
  assert.ok(cut.simplifications.includes("fade"));
});

test("a custom music track yields a music audio clip spanning the whole film", () => {
  const base = plan([shot("a", { trimEnd: 2 }), shot("b", { trimEnd: 2 })]);
  base.audio = {
    ...NODE_FLOW_MUSIC_DEFAULTS,
    musicUrl: "https://cdn.test/theme.mp3",
    musicName: "Theme",
    duckMusic: true,
  };
  const cut = buildNodeFlowEditorCut(base);
  const music = cut.audio.find((entry) => entry.kind === "music");
  assert.ok(music);
  assert.equal(music.fileName, "Theme.mp3");
  assert.equal(music.timelineInFrames, 0);
  assert.equal(music.timelineOutFrames, cut.totalFrames);
  assert.ok(cut.simplifications.includes("ducking"));
});
