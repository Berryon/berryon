import assert from "node:assert/strict";
import test from "node:test";
import fc from "fast-check";
import { buildNodeFlowCapcutDraft } from "./node-flow-editor-capcut";
import { buildNodeFlowEditorCut, type NodeFlowEditorSound } from "./node-flow-editor-cut";
import { buildNodeFlowFcpxml } from "./node-flow-editor-fcpxml";
import { NODE_FLOW_MUSIC_DEFAULTS, type NodeFlowTimelinePlan } from "./node-flow-timeline";

interface WindowSpec {
  trimStart: number;
  trimEnd: number;
  sourceDuration: number;
  narration: string;
  voiceoverUrl: string | null;
  voiceDuration: number | null;
}

function planFromWindows(
  windows: WindowSpec[],
  musicUrl: string | null,
  musicDuration: number | null,
): { plan: NodeFlowTimelinePlan; durations: Map<string, NodeFlowEditorSound> } {
  const durations = new Map<string, NodeFlowEditorSound>();
  const plan: NodeFlowTimelinePlan = {
    shots: windows.map((window, index) => {
      const nodeId = `shot-${index}`;
      if (window.voiceoverUrl && window.voiceDuration !== null) {
        durations.set(window.voiceoverUrl, { seconds: window.voiceDuration, channels: 1 });
      }
      return {
        nodeId,
        title: `Shot ${index}`,
        mediaUrl: `https://cdn.test/${nodeId}.mp4`,
        sourceDuration: window.sourceDuration,
        trimStart: window.trimStart,
        trimEnd: window.trimEnd,
        duration: window.trimEnd - window.trimStart,
        status: "succeeded",
        narration: window.narration,
        voiceoverUrl: window.voiceoverUrl,
        voiceoverName: null,
        shotSize: null,
        dialogue: "",
        width: 1920,
        height: 1080,
      };
    }),
    transition: "cut",
    totalSeconds: windows.reduce((total, window) => total + window.trimEnd - window.trimStart, 0),
    audio: musicUrl
      ? { ...NODE_FLOW_MUSIC_DEFAULTS, musicUrl, musicName: "Theme" }
      : { ...NODE_FLOW_MUSIC_DEFAULTS },
    exportQuality: "1080p",
  };
  if (musicUrl && musicDuration !== null)
    durations.set(musicUrl, { seconds: musicDuration, channels: 2 });
  return { plan, durations };
}

const windowArb = fc.record({
  trimStart: fc.double({ min: 0, max: 4, noNaN: true }),
  duration: fc.double({ min: 0.5, max: 8, noNaN: true }),
  narration: fc.constantFrom("", "hello", "你好世界"),
  hasVoiceover: fc.boolean(),
  voiceDuration: fc.double({ min: 0.1, max: 6, noNaN: true }),
});

function toWindows(
  specs: Array<{
    trimStart: number;
    duration: number;
    narration: string;
    hasVoiceover: boolean;
    voiceDuration: number;
  }>,
): WindowSpec[] {
  return specs.map((spec, index) => ({
    trimStart: spec.trimStart,
    trimEnd: spec.trimStart + spec.duration,
    sourceDuration: spec.trimStart + spec.duration + 1,
    narration: spec.narration,
    voiceoverUrl: spec.hasVoiceover ? `https://cdn.test/vo-${index}.mp3` : null,
    voiceDuration: spec.hasVoiceover ? spec.voiceDuration : null,
  }));
}

function parseXmeml(xml: string): {
  items: Array<{ start: number; end: number; in: number; out: number; file: string }>;
  tracks: Array<Array<{ start: number; end: number }>>;
  fileDurations: Map<string, number>;
} {
  const fileDurations = new Map<string, number>();
  for (const match of xml.matchAll(/<file id="([^"]+)">([\s\S]*?)<\/file>/g)) {
    const duration = match[2].match(/<duration>(\d+)<\/duration>/)?.[1];
    if (duration) fileDurations.set(match[1], Number(duration));
  }
  const items = [
    ...xml.matchAll(
      /<(?:clipitem|generatoritem) id="[^"]+">([\s\S]*?)<\/(?:clipitem|generatoritem)>/g,
    ),
  ].map((match) => {
    const body = match[1];
    return {
      start: Number(body.match(/<start>(-?\d+)<\/start>/)?.[1]),
      end: Number(body.match(/<end>(-?\d+)<\/end>/)?.[1]),
      in: Number(body.match(/<in>(-?\d+)<\/in>/)?.[1]),
      out: Number(body.match(/<out>(-?\d+)<\/out>/)?.[1]),
      file: body.match(/<file id="([^"]+)"/)?.[1] ?? "",
    };
  });
  const tracks = [...xml.matchAll(/<track>([\s\S]*?)<\/track>/g)].map((trackMatch) => {
    return [
      ...trackMatch[1].matchAll(
        /<(?:clipitem|generatoritem) id="[^"]+">([\s\S]*?)<\/(?:clipitem|generatoritem)>/g,
      ),
    ]
      .map((match) => {
        const body = match[1];
        return {
          start: Number(body.match(/<start>(-?\d+)<\/start>/)?.[1]),
          end: Number(body.match(/<end>(-?\d+)<\/end>/)?.[1]),
        };
      })
      .filter((entry) => Number.isFinite(entry.start) && Number.isFinite(entry.end));
  });
  return { items, tracks, fileDurations };
}

test("serialized xmeml preserves frame-exact invariants", () => {
  fc.assert(
    fc.property(
      fc.array(windowArb, { minLength: 1, maxLength: 12 }),
      fc.boolean(),
      fc.double({ min: 0.5, max: 12, noNaN: true }),
      (specs, hasMusic, musicDuration) => {
        const windows = toWindows(specs);
        const musicUrl = hasMusic ? "https://cdn.test/theme.mp3" : null;
        const { plan, durations } = planFromWindows(windows, musicUrl, musicDuration);
        const cut = buildNodeFlowEditorCut(plan, { sounds: durations });
        const xml = buildNodeFlowFcpxml(cut);
        const parsed = parseXmeml(xml);

        for (const item of parsed.items) {
          assert.equal(item.end - item.start, item.out - item.in, "end-start must equal out-in");
          assert.ok(item.in >= 0, "in must be non-negative");
          assert.ok(item.out > item.in, "out must exceed in");
          const sourceDuration = parsed.fileDurations.get(item.file);
          if (sourceDuration !== undefined) {
            assert.ok(item.out <= sourceDuration, "out must stay within source duration");
          }
        }

        for (const track of parsed.tracks) {
          const sorted = [...track].sort((a, b) => a.start - b.start);
          for (let i = 1; i < sorted.length; i += 1) {
            assert.ok(sorted[i].start >= sorted[i - 1].end, "items must not overlap in a track");
          }
        }

        const videoEnds = parsed.tracks[0]?.map((entry) => entry.end) ?? [];
        const lastEnd = videoEnds.length > 0 ? Math.max(...videoEnds) : 0;
        assert.equal(lastEnd, cut.totalFrames, "last video end must equal total frames");
      },
    ),
    { seed: 401, numRuns: 200 },
  );
});

function parseCapcut(content: Record<string, unknown>): {
  tracks: Array<Array<{ start: number; end: number; duration: number }>>;
  materials: Map<string, number>;
} {
  const tracks = (content.tracks as Array<Record<string, unknown>>).map((track) => {
    const segments = track.segments as Array<Record<string, unknown>>;
    return segments.map((segment) => {
      const target = segment.target_timerange as Record<string, number>;
      return {
        start: target.start,
        end: target.start + target.duration,
        duration: target.duration,
      };
    });
  });
  const materials = new Map<string, number>();
  for (const kind of ["videos", "audios"] as const) {
    const list = (content.materials as Record<string, Array<Record<string, unknown>>>)[kind] ?? [];
    for (const material of list) {
      materials.set(material.id as string, material.duration as number);
    }
  }
  return { tracks, materials };
}

test("serialized capcut draft preserves frame-exact invariants", () => {
  fc.assert(
    fc.property(
      fc.array(windowArb, { minLength: 1, maxLength: 12 }),
      fc.boolean(),
      fc.double({ min: 0.5, max: 12, noNaN: true }),
      (specs, hasMusic, musicDuration) => {
        const windows = toWindows(specs);
        const musicUrl = hasMusic ? "https://cdn.test/theme.mp3" : null;
        const { plan, durations } = planFromWindows(windows, musicUrl, musicDuration);
        const cut = buildNodeFlowEditorCut(plan, { sounds: durations });
        const draft = buildNodeFlowCapcutDraft(cut);
        const content = JSON.parse(draft.draftContentJson) as Record<string, unknown>;
        const parsed = parseCapcut(content);
        const totalMicros = content.duration as number;

        for (const track of parsed.tracks) {
          const sorted = [...track].sort((a, b) => a.start - b.start);
          for (let i = 1; i < sorted.length; i += 1) {
            assert.ok(sorted[i].start >= sorted[i - 1].end, "segments must not overlap in a track");
          }
        }
        for (const segment of parsed.tracks.flat()) {
          assert.ok(segment.start >= 0);
          assert.ok(segment.end <= totalMicros);
        }
        assert.equal(content.fps, 30);
        assert.equal(content.duration, Math.round(cut.totalFrames * (1_000_000 / 30)));
      },
    ),
    { seed: 402, numRuns: 200 },
  );
});
