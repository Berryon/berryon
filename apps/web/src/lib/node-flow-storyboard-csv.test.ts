import assert from "node:assert/strict";
import test from "node:test";
import {
  createNodeFlowDocument,
  type NodeFlowDocument,
  type NodeFlowNode,
  type NodeFlowTimeline,
  type NodeFlowVideoDraft,
  nodeFlowDocumentSchema,
} from "@repo/shared";
import { createNodeFlowNode } from "./node-flow.ts";
import {
  applyNodeFlowFilmTemplate,
  applyNodeFlowStoryboardCsv,
  buildNodeFlowFilmTemplate,
  buildNodeFlowStoryboardCsv,
  type NodeFlowFilmTemplate,
  parseNodeFlowFilmTemplate,
  parseNodeFlowStoryboardCsv,
} from "./node-flow-storyboard-csv.ts";
import {
  buildNodeFlowTimeline,
  type NodeFlowTimelinePlan,
  updateNodeFlowTimelineShot,
} from "./node-flow-timeline.ts";

/** P0 #3 storyboard contract: editable shot metadata, CSV sheets and portable film templates. */

const BASE_VIDEO: NodeFlowVideoDraft = {
  model: "veo-3.1-fast-generate-preview",
  mode: "text",
  duration: 4,
  aspectRatio: "16:9",
};

const MUSIC_URL = "https://cdn.example.com/music/custom.mp3";
const VOICE_URL = "https://cdn.example.com/voice/take-1.mp3";

const CSV_FIXTURE =
  "shot,shot_size,duration_seconds,narration,dialogue,status\n" +
  '1,close-up,2.5,"He said ""hi"", then left",Line one Line two,idle\n' +
  '2,,1.0,"multi,comma",,idle\n';

function videoNode(
  id: string,
  position: { x: number; y: number },
  options: { video?: NodeFlowVideoDraft } = {},
): NodeFlowNode {
  return createNodeFlowNode("video", position, {
    id,
    title: id,
    prompt: `Prompt ${id}`,
    video: options.video ?? BASE_VIDEO,
  });
}

function documentWith(nodes: NodeFlowNode[]): NodeFlowDocument {
  const document = createNodeFlowDocument();
  document.nodes.push(...nodes);
  return document;
}

function timelineDocument(nodes: NodeFlowNode[], timeline: NodeFlowTimeline): NodeFlowDocument {
  const document = documentWith(nodes);
  document.timeline = timeline;
  return document;
}

function assertValidDocument(document: NodeFlowDocument): void {
  const parsed = nodeFlowDocumentSchema.safeParse(document);
  assert.ok(
    parsed.success,
    parsed.success ? undefined : JSON.stringify(parsed.error.issues, null, 2),
  );
}

function shotOf(plan: NodeFlowTimelinePlan, nodeId: string) {
  const shot = plan.shots.find((entry) => entry.nodeId === nodeId);
  assert.ok(shot);
  return shot;
}

function storyboardPlan(): NodeFlowTimelinePlan {
  return buildNodeFlowTimeline(
    timelineDocument([videoNode("a", { x: 0, y: 0 }), videoNode("b", { x: 0, y: 100 })], {
      shots: [
        {
          nodeId: "a",
          trimStart: 0,
          trimEnd: 2.5,
          shotSize: "close-up",
          narration: 'He said "hi", then left',
          dialogue: "Line one\nLine two",
        },
        { nodeId: "b", trimStart: 0.5, trimEnd: 1.5, narration: "multi,comma" },
      ],
      transition: "fade",
      audio: { musicTrack: "rain-ambient", musicVolume: 0.5 },
    }),
  );
}

test("shotSize and dialogue update, persist, trim, cap and clear", () => {
  const document = documentWith([videoNode("a", { x: 0, y: 0 })]);
  const withMetadata = updateNodeFlowTimelineShot(document, "a", {
    shotSize: "medium",
    dialogue: `  ${"d".repeat(600)}  `,
  });
  assertValidDocument(withMetadata);
  assert.equal(withMetadata.timeline?.shots[0]?.shotSize, "medium");
  assert.equal(withMetadata.timeline?.shots[0]?.dialogue?.length, 500);
  assert.equal(document.timeline, undefined, "the input document is not mutated");
  assert.equal(shotOf(buildNodeFlowTimeline(withMetadata), "a").shotSize, "medium");

  // Invalid sizes are ignored, null/"" clears, and other metadata is preserved by a no-op write.
  assert.equal(
    updateNodeFlowTimelineShot(withMetadata, "a", { shotSize: "zoom" as never }),
    withMetadata,
  );
  const cleared = updateNodeFlowTimelineShot(withMetadata, "a", {
    shotSize: null,
    dialogue: "",
  });
  assertValidDocument(cleared);
  assert.equal("shotSize" in (cleared.timeline?.shots[0] ?? {}), false);
  assert.equal("dialogue" in (cleared.timeline?.shots[0] ?? {}), false);
  const shot = shotOf(buildNodeFlowTimeline(cleared), "a");
  assert.equal(shot.shotSize, null);
  assert.equal(shot.dialogue, "");
  assert.equal(shot.narration, "");
  assert.equal(shot.trimEnd, 4);

  // Persisted values are read back (invalid persisted sizes fall back to null).
  const persisted = timelineDocument([videoNode("a", { x: 0, y: 0 })], {
    shots: [
      {
        nodeId: "a",
        shotSize: "wide",
        dialogue: "  Read me  ",
      },
    ],
    transition: "cut",
  });
  const read = shotOf(buildNodeFlowTimeline(persisted), "a");
  assert.equal(read.shotSize, "wide");
  assert.equal(read.dialogue, "Read me");
  const inMemoryJunk = timelineDocument([videoNode("a", { x: 0, y: 0 })], {
    shots: [{ nodeId: "a", shotSize: "zoom" as never }],
    transition: "cut",
  });
  assert.equal(shotOf(buildNodeFlowTimeline(inMemoryJunk), "a").shotSize, null);
});

test("CSV export is a deterministic, properly escaped storyboard sheet", () => {
  const csv = buildNodeFlowStoryboardCsv(storyboardPlan());
  assert.equal(csv, CSV_FIXTURE);
  assert.equal(csv.startsWith("\uFEFF"), false, "no BOM");
  assert.ok(csv.endsWith("\n"), "trailing newline");

  // Empty plans still emit the header row.
  const empty = buildNodeFlowStoryboardCsv({
    shots: [],
    transition: "cut",
    totalSeconds: 0,
    audio: {
      musicTrack: "none",
      musicVolume: 0.35,
      shotAudioVolume: 1,
      duckMusic: true,
      musicUrl: null,
      musicName: null,
    },
  });
  assert.equal(empty, "shot,shot_size,duration_seconds,narration,dialogue,status\n");
});

test("CSV parsing tolerates BOM, CRLF, blank lines, quoted newlines and extra columns", () => {
  const text =
    "\uFEFFShot , Shot_Size,Director,DURATION_SECONDS,Narration,Dialogue,status\r\n" +
    "\r\n" +
    '1,wide,Alice,2.0,"Line with\r\nbreak",,"idle"\r\n' +
    '2,,Bob,1.0,"He said ""go""",Second line,idle\r\n';
  const { rows, errors } = parseNodeFlowStoryboardCsv(text);
  assert.deepEqual(errors, []);
  assert.deepEqual(rows, [
    { shotIndex: 1, shotSize: "wide", narration: "Line with\r\nbreak", dialogue: "" },
    { shotIndex: 2, shotSize: null, narration: 'He said "go"', dialogue: "Second line" },
  ]);

  // The exported sheet parses back into the same effective rows.
  const roundTrip = parseNodeFlowStoryboardCsv(CSV_FIXTURE);
  assert.deepEqual(roundTrip.errors, []);
  assert.deepEqual(roundTrip.rows, [
    {
      shotIndex: 1,
      shotSize: "close-up",
      narration: 'He said "hi", then left',
      dialogue: "Line one Line two",
    },
    { shotIndex: 2, shotSize: null, narration: "multi,comma", dialogue: "" },
  ]);
});

test("CSV parsing reports bad shot numbers, duplicates and unknown sizes", () => {
  const text =
    "shot,shot_size,narration,dialogue\n" +
    "1,wide,First,\n" +
    "abc,,Bad index,\n" +
    "0,,Zero index,\n" +
    "2,bogus,Unknown size,\n" +
    "2,wide,Duplicate,\n";
  const { rows, errors } = parseNodeFlowStoryboardCsv(text);
  assert.deepEqual(
    rows.map((row) => [row.shotIndex, row.shotSize, row.narration]),
    [
      [1, "wide", "First"],
      [2, null, "Unknown size"],
    ],
  );
  assert.ok(errors.some((error) => error.includes('invalid shot index "abc"')));
  assert.ok(errors.some((error) => error.includes('invalid shot index "0"')));
  assert.ok(errors.some((error) => error.includes('unknown shot_size "bogus"')));
  assert.ok(errors.some((error) => error.includes("duplicate shot 2")));

  assert.deepEqual(parseNodeFlowStoryboardCsv(""), { rows: [], errors: ["CSV is empty"] });
  assert.deepEqual(parseNodeFlowStoryboardCsv("  \r\n\r\n"), {
    rows: [],
    errors: ["CSV is empty"],
  });
  assert.deepEqual(parseNodeFlowStoryboardCsv("director,status\nAlice,idle"), {
    rows: [],
    errors: ['CSV header must contain a "shot" column'],
  });
});

test("CSV apply follows shot numbers, ignores out-of-range rows and returns unchanged documents", () => {
  const document = timelineDocument(
    [
      videoNode("a", { x: 0, y: 0 }),
      videoNode("b", { x: 0, y: 100 }),
      videoNode("c", { x: 0, y: 200 }),
    ],
    {
      shots: [
        { nodeId: "a", trimStart: 0, trimEnd: 2, narration: "Old A", shotSize: "wide" },
        { nodeId: "b", trimStart: 0.5, trimEnd: 1.5, narration: "Old B", dialogue: "Old line" },
        { nodeId: "c", trimStart: 0, trimEnd: 3 },
      ],
      transition: "cut",
    },
  );
  const before = JSON.stringify(document);

  const next = applyNodeFlowStoryboardCsv(document, [
    // Deliberately out of order; shot 9 does not exist and is ignored.
    { shotIndex: 3, shotSize: "detail", narration: "New C", dialogue: "C line" },
    { shotIndex: 9, shotSize: "wide", narration: "Ignored", dialogue: "" },
    { shotIndex: 1, shotSize: null, narration: "New A", dialogue: "" },
  ]);
  assertValidDocument(next);
  assert.equal(JSON.stringify(document), before, "the input document is not mutated");

  const plan = buildNodeFlowTimeline(next);
  assert.deepEqual(
    plan.shots.map((shot) => [shot.nodeId, shot.shotSize, shot.narration, shot.dialogue]),
    [
      ["a", null, "New A", ""],
      ["b", null, "Old B", "Old line"],
      ["c", "detail", "New C", "C line"],
    ],
  );
  // Trims are preserved by the CSV apply.
  assert.deepEqual(
    plan.shots.map((shot) => [shot.trimStart, shot.trimEnd]),
    [
      [0, 2],
      [0.5, 1.5],
      [0, 3],
    ],
  );

  // Re-applying the same rows (or an empty batch) is a no-op by reference.
  const rowsAgain = parseNodeFlowStoryboardCsv(
    "shot,shot_size,narration,dialogue\n1,,New A,\n3,detail,New C,C line\n",
  ).rows;
  assert.equal(applyNodeFlowStoryboardCsv(next, rowsAgain), next);
  assert.equal(applyNodeFlowStoryboardCsv(next, []), next);
  assert.equal(
    applyNodeFlowStoryboardCsv(next, [
      { shotIndex: 0, shotSize: null, narration: "", dialogue: "" },
    ]),
    next,
  );

  // A partial row is authoritative: an empty dialogue/shot_size cell clears them.
  const partial = applyNodeFlowStoryboardCsv(next, [
    { shotIndex: 3, shotSize: null, narration: "Only narration", dialogue: "" },
  ]);
  const partialShot = shotOf(buildNodeFlowTimeline(partial), "c");
  assert.deepEqual(
    [partialShot.shotSize, partialShot.narration, partialShot.dialogue],
    [null, "Only narration", ""],
  );
});

test("film template build is asset-free, canonical and round-trips", () => {
  const document = timelineDocument(
    [videoNode("a", { x: 0, y: 0 }), videoNode("b", { x: 0, y: 100 })],
    {
      shots: [
        {
          nodeId: "a",
          trimStart: 0,
          trimEnd: 2.5,
          shotSize: "wide",
          narration: "Opening",
          dialogue: "Hello",
          voiceoverUrl: VOICE_URL,
        },
        { nodeId: "b", trimStart: 0.5, trimEnd: 1.5 },
      ],
      transition: "fade",
      audio: { musicTrack: "rain-ambient", musicVolume: 0.5, musicUrl: MUSIC_URL },
    },
  );
  const template = buildNodeFlowFilmTemplate(buildNodeFlowTimeline(document));

  assert.equal(
    JSON.stringify(template),
    '{"format":"berryon-film-template","version":1,"transition":"fade","audio":{"musicTrack":"rain-ambient","musicVolume":0.5,"shotAudioVolume":1,"duckMusic":true},"shots":[{"shotSize":"wide","narration":"Opening","dialogue":"Hello"},{"shotSize":null,"narration":"","dialogue":""}]}',
  );
  assert.deepEqual(Object.keys(template.audio), [
    "musicTrack",
    "musicVolume",
    "shotAudioVolume",
    "duckMusic",
  ]);
  assert.equal("musicUrl" in template.audio, false);
  assert.equal("musicName" in template.audio, false);
  for (const shot of template.shots) {
    assert.equal("voiceoverUrl" in shot, false);
    assert.equal("trimStart" in shot, false);
    assert.equal("trimEnd" in shot, false);
  }

  const parsed = parseNodeFlowFilmTemplate(JSON.stringify(template));
  assert.deepEqual(parsed.errors, []);
  assert.deepEqual(parsed.template, template);
});

test("film template parser rejects malformed documents", () => {
  const valid = buildNodeFlowFilmTemplate(storyboardPlan());
  const clone = (): Record<string, unknown> => JSON.parse(JSON.stringify(valid));

  const cases: Array<[string, unknown]> = [
    ["not json", "{"],
    ["empty", ""],
    ["not an object", []],
    ["wrong format", { ...clone(), format: "other-film-template" }],
    ["wrong version", { ...clone(), version: 2 }],
    ["bad transition", { ...clone(), transition: "dissolve" }],
    ["audio not object", { ...clone(), audio: "loud" }],
    ["unknown track", { ...clone(), audio: { ...valid.audio, musicTrack: "jazz" } }],
    ["bad volume", { ...clone(), audio: { ...valid.audio, musicVolume: 1.5 } }],
    ["bad duck", { ...clone(), audio: { ...valid.audio, duckMusic: "yes" } }],
    ["shots not array", { ...clone(), shots: "none" }],
    ["shot not object", { ...clone(), shots: [42] }],
    ["bad shot size", { ...clone(), shots: [{ shotSize: "zoom", narration: "", dialogue: "" }] }],
    ["bad narration type", { ...clone(), shots: [{ shotSize: null, narration: 1, dialogue: "" }] }],
  ];
  for (const [label, value] of cases) {
    const result = parseNodeFlowFilmTemplate(
      typeof value === "string" ? value : JSON.stringify(value),
    );
    assert.equal(result.template, null, label);
    assert.ok(result.errors.length > 0, label);
  }
});

test("film template apply requires the exact shot count and is a no-op otherwise", () => {
  const document = documentWith([videoNode("a", { x: 0, y: 0 }), videoNode("b", { x: 0, y: 100 })]);
  const template = buildNodeFlowFilmTemplate(storyboardPlan());

  const tooFew = { ...template, shots: template.shots.slice(0, 1) };
  assert.equal(applyNodeFlowFilmTemplate(document, tooFew), document);
  const tooMany = { ...template, shots: [...template.shots, template.shots[0] as never] };
  assert.equal(applyNodeFlowFilmTemplate(document, tooMany), document);
});

test("film template apply sets direction/audio/metadata and preserves assets and trims", () => {
  const document = timelineDocument(
    [videoNode("a", { x: 0, y: 0 }), videoNode("b", { x: 0, y: 100 })],
    {
      shots: [
        {
          nodeId: "a",
          trimStart: 0,
          trimEnd: 2.5,
          narration: "Old A",
          dialogue: "Old line",
          shotSize: "wide",
        },
        {
          nodeId: "b",
          trimStart: 0.5,
          trimEnd: 1.5,
          voiceoverUrl: VOICE_URL,
          voiceoverName: "Take 1",
        },
      ],
      transition: "cut",
      audio: {
        musicTrack: "night-air",
        musicVolume: 0.6,
        shotAudioVolume: 0.9,
        duckMusic: true,
        musicUrl: MUSIC_URL,
        musicName: "Custom theme",
      },
    },
  );
  const before = JSON.stringify(document);
  const template: NodeFlowFilmTemplate = {
    format: "berryon-film-template",
    version: 1,
    transition: "fade",
    audio: {
      musicTrack: "rain-ambient",
      musicVolume: 0.5,
      shotAudioVolume: 0.8,
      duckMusic: false,
    },
    shots: [
      { shotSize: "close-up", narration: "New A", dialogue: "Say A" },
      { shotSize: "detail", narration: "", dialogue: "" },
    ],
  };

  const next = applyNodeFlowFilmTemplate(document, template);
  assertValidDocument(next);
  assert.equal(JSON.stringify(document), before, "the input document is not mutated");

  const plan = buildNodeFlowTimeline(next);
  assert.equal(plan.transition, "fade");
  assert.deepEqual(plan.audio, {
    musicTrack: "rain-ambient",
    musicVolume: 0.5,
    shotAudioVolume: 0.8,
    duckMusic: false,
    musicUrl: MUSIC_URL,
    musicName: "Custom theme",
  });
  assert.deepEqual(
    plan.shots.map((shot) => [shot.nodeId, shot.shotSize, shot.narration, shot.dialogue]),
    [
      ["a", "close-up", "New A", "Say A"],
      ["b", "detail", "", ""],
    ],
  );
  // Trims and uploaded voiceover survive a template apply.
  assert.deepEqual(
    plan.shots.map((shot) => [shot.trimStart, shot.trimEnd, shot.voiceoverUrl, shot.voiceoverName]),
    [
      [0, 2.5, null, null],
      [0.5, 1.5, VOICE_URL, "Take 1"],
    ],
  );

  // Applying the same template again is idempotent and returns the same reference.
  assert.equal(applyNodeFlowFilmTemplate(next, template), next);
});
