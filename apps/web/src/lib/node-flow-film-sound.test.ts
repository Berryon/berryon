import assert from "node:assert/strict";
import test from "node:test";
import { createNodeFlowDocument, type NodeFlowDocument } from "@repo/shared";
import { createNodeFlowNode } from "./node-flow";
import { buildNodeFlowEditorCut } from "./node-flow-editor-cut";
import { type LoadedShot, mixNodeFlowFilmAudio } from "./node-flow-film-export-audio";
import {
  countPendingFilmAudio,
  filmMusicLevelAt,
  getFilmMusicLevels,
  getFilmMusicUrl,
  getFilmVoiceLength,
  planFilmMusicLevels,
} from "./node-flow-film-sound";
import {
  buildNodeFlowSrt,
  buildNodeFlowTimeline,
  getNodeFlowTimelineSubtitleCues,
  setNodeFlowTimelineAudio,
  setNodeFlowTimelineCaptions,
  updateNodeFlowTimelineShot,
} from "./node-flow-timeline";

const MUSIC = "https://cdn.test/music.mp3";

function film(): NodeFlowDocument {
  let document = createNodeFlowDocument();
  for (const [index, id] of ["a", "b"].entries())
    document.nodes.push(
      createNodeFlowNode(
        "video",
        { x: index * 400, y: 0 },
        { id, title: id, media: { id, url: `https://cdn.test/${id}.mp4`, duration: 4 } },
      ),
    );
  document.nodes.push(
    createNodeFlowNode(
      "audio",
      { x: 0, y: 400 },
      { id: "voice", media: { id: "v", url: "https://cdn.test/voice.mp3", duration: 2 } },
    ),
    createNodeFlowNode(
      "audio",
      { x: 400, y: 400 },
      { id: "music", title: "Piano", media: { id: "m", url: MUSIC, duration: 30 } },
    ),
  );
  document = updateNodeFlowTimelineShot(document, "a", {
    narration: "Hello",
    voiceoverNodeId: "voice",
  });
  document = updateNodeFlowTimelineShot(document, "b", { narration: "Bye" });
  return setNodeFlowTimelineAudio(document, { musicNodeId: "music", musicVolume: 0.5 });
}

function without(document: NodeFlowDocument, id: string): NodeFlowDocument {
  return {
    ...document,
    nodes: document.nodes.map((node) => (node.id === id ? { ...node, media: null } : node)),
  };
}

async function exportedGain(document: NodeFlowDocument) {
  const plan = buildNodeFlowTimeline(document);
  const points: { time: number; gain: number }[] = [];
  const voices: number[][] = [];
  const gains: unknown[] = [];
  const sound = (duration: number) => ({ duration }) as AudioBuffer;
  const shots = plan.shots.map((shot) => ({
    video: null,
    audio: null,
    trim: { start: shot.trimStart, end: shot.trimEnd, duration: shot.duration },
    narration: shot.narration,
    voiceover: shot.voiceoverUrl ? sound(shot.voiceoverSeconds ?? 0) : null,
  })) as unknown as LoadedShot[];
  class Context {
    destination = {};
    createGain() {
      const automate = (gain: number, time: number) => points.push({ time, gain });
      const node = {
        connect() {},
        gain: { setValueAtTime: automate, linearRampToValueAtTime: automate },
      };
      gains.push(node);
      return node;
    }
    createBufferSource() {
      return {
        buffer: null,
        connect() {},
        start: (...args: number[]) => {
          if (args.length === 3) voices.push(args);
        },
      };
    }
    async decodeAudioData() {
      return sound(30);
    }
    async startRendering() {
      return { numberOfChannels: 1, getChannelData: () => new Float32Array(1) };
    }
  }
  const saved = { fetch: globalThis.fetch, context: globalThis.OfflineAudioContext };
  Object.assign(globalThis, {
    fetch: async () => new Response(new ArrayBuffer(1)),
    OfflineAudioContext: Context,
  });
  try {
    await mixNodeFlowFilmAudio(
      shots,
      plan.totalSeconds,
      plan.transition,
      plan.audio,
      getNodeFlowTimelineSubtitleCues(plan),
    );
  } finally {
    Object.assign(globalThis, { fetch: saved.fetch, OfflineAudioContext: saved.context });
  }
  return { plan, points, voices, musicPlayed: gains.length > 0 };
}

test("the preview follows the exact music automation and voice start of the export", async () => {
  for (const [name, document] of [
    ["voice", film()],
    ["captions only", without(film(), "voice")],
    ["captions off", setNodeFlowTimelineCaptions(without(film(), "voice"), false)],
    ["no ducking", setNodeFlowTimelineAudio(film(), { duckMusic: false })],
  ] as const) {
    const { plan, points } = await exportedGain(document);
    assert.deepEqual(planFilmMusicLevels(plan), points, name);
  }
  const { voices } = await exportedGain(film());
  assert.deepEqual(voices, [[0.2, 0, 2]]);
});

test("music dips only while a voice is heard and returns afterwards", () => {
  const levels = planFilmMusicLevels(buildNodeFlowTimeline(film()));
  const at = (time: number) => Number(filmMusicLevelAt(levels, time).toFixed(3));
  assert.equal(at(0), 0.5);
  assert.equal(at(1), 0.175);
  assert.equal(at(2.2), 0.175);
  assert.equal(at(3), 0.5);
  assert.equal(at(7.9), 0.5);
});

test("music levels never run backwards when voices touch the end of the film", () => {
  const levels = getFilmMusicLevels(
    [
      { start: 0.2, end: 4 },
      { start: 4.2, end: 5 },
      { start: 5.2, end: 5.3 },
    ],
    1,
    5,
  );
  for (const [index, level] of levels.entries())
    assert.ok(level.time >= (levels[index - 1]?.time ?? 0) && level.time <= 5);
  assert.equal(levels.at(-1)?.time, 5);
});

test("music that is not ready stays silent everywhere instead of playing an older track", async () => {
  const track = setNodeFlowTimelineAudio(film(), { musicTrack: "rain-ambient" });
  const bound = without(setNodeFlowTimelineAudio(track, { musicNodeId: "music" }), "music");
  const { plan, musicPlayed } = await exportedGain(bound);
  assert.equal(plan.audio.musicTrack, "rain-ambient");
  assert.equal(getFilmMusicUrl(plan.audio), null);
  assert.equal(musicPlayed, false);
  assert.equal(buildNodeFlowEditorCut(plan).audio.filter(({ kind }) => kind === "music").length, 0);
});

test("sounds without media, or being generated again, count as not ready", () => {
  assert.equal(countPendingFilmAudio(buildNodeFlowTimeline(film())), 0);
  const waiting = buildNodeFlowTimeline(without(without(film(), "music"), "voice"));
  assert.equal(countPendingFilmAudio(waiting), 2);
  assert.equal(
    countPendingFilmAudio(buildNodeFlowTimeline(film()), (id) => id === "voice"),
    1,
  );
});

test("captions off removes them from the SRT and the project exports, not the voice", () => {
  const on = buildNodeFlowTimeline(film());
  assert.match(buildNodeFlowSrt(on), /Hello/);
  assert.equal(buildNodeFlowEditorCut(on).captions.length, 2);
  const off = buildNodeFlowTimeline(setNodeFlowTimelineCaptions(film(), false));
  assert.equal(buildNodeFlowSrt(off), buildNodeFlowSrt(on));
  const cut = buildNodeFlowEditorCut(off);
  assert.equal(cut.captions.length, 0);
  assert.equal(cut.audio.filter(({ kind }) => kind === "voiceover").length, 1);
});

test("a voice is cut at the end of its clip and dropped when nothing can be heard", () => {
  assert.equal(getFilmVoiceLength(2, 4), 2);
  assert.equal(getFilmVoiceLength(9, 4), 3.8);
  assert.equal(getFilmVoiceLength(9, 0.2), 0);
});
