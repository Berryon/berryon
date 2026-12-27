import assert from "node:assert/strict";
import test from "node:test";
import { buildNodeFlowEditorCut } from "./node-flow-editor-cut";
import { buildNodeFlowFcpxml } from "./node-flow-editor-fcpxml";
import { NODE_FLOW_MUSIC_DEFAULTS, type NodeFlowTimelinePlan } from "./node-flow-timeline";

function clipField(xml: string, id: string, field: string): string {
  const clip = xml.match(new RegExp(`<clipitem id="${id}">([\\s\\S]*?)</clipitem>`))?.[1];
  return clip?.match(new RegExp(`<${field}>(-?\\d+)</${field}>`))?.[1] ?? "";
}

function clipBody(xml: string, id: string): string {
  return xml.match(new RegExp(`<clipitem id="${id}">([\\s\\S]*?)</clipitem>`))?.[1] ?? "";
}

function generatorField(xml: string, id: string, field: string): string {
  const clip = xml.match(new RegExp(`<generatoritem id="${id}">([\\s\\S]*?)</generatoritem>`))?.[1];
  return clip?.match(new RegExp(`<${field}>(-?\\d+)</${field}>`))?.[1] ?? "";
}

function goldenPlan(): { plan: NodeFlowTimelinePlan; durations: Map<string, number> } {
  const plan: NodeFlowTimelinePlan = {
    shots: [
      {
        nodeId: "a",
        title: "A",
        mediaUrl: "https://cdn.test/a.mp4",
        sourceDuration: 2,
        trimStart: 0,
        trimEnd: 2,
        duration: 2,
        status: "succeeded",
        narration: "cap one",
        voiceoverUrl: null,
        voiceoverName: null,
        shotSize: null,
        dialogue: "",
        width: 1920,
        height: 1080,
      },
      {
        nodeId: "b",
        title: "B",
        mediaUrl: "https://cdn.test/b.mp4",
        sourceDuration: 5,
        trimStart: 1,
        trimEnd: 4,
        duration: 3,
        status: "succeeded",
        narration: "",
        voiceoverUrl: "https://cdn.test/vo.mp3",
        voiceoverName: "Narration",
        shotSize: null,
        dialogue: "",
        width: 1920,
        height: 1080,
      },
      {
        nodeId: "c",
        title: "C",
        mediaUrl: "https://cdn.test/c.mp4",
        sourceDuration: 1,
        trimStart: 0,
        trimEnd: 1,
        duration: 1,
        status: "succeeded",
        narration: "",
        voiceoverUrl: null,
        voiceoverName: null,
        shotSize: null,
        dialogue: "",
        width: 1920,
        height: 1080,
      },
    ],
    transition: "cut",
    totalSeconds: 6,
    audio: {
      ...NODE_FLOW_MUSIC_DEFAULTS,
      musicUrl: "https://cdn.test/theme.mp3",
      musicName: "Theme",
    },
    exportQuality: "1080p",
  };
  const durations = new Map<string, number>([
    ["https://cdn.test/vo.mp3", 1],
    ["https://cdn.test/theme.mp3", 2.5],
  ]);
  return { plan, durations };
}

test("golden xmeml has hand-computed start/end/in/out for every item", () => {
  const { plan, durations } = goldenPlan();
  const cut = buildNodeFlowEditorCut(plan, { mediaDurations: durations });
  const xml = buildNodeFlowFcpxml(cut);

  assert.equal(cut.totalFrames, 180);

  assert.deepEqual(
    {
      start: clipField(xml, "clip-1", "start"),
      end: clipField(xml, "clip-1", "end"),
      in: clipField(xml, "clip-1", "in"),
      out: clipField(xml, "clip-1", "out"),
    },
    { start: "0", end: "60", in: "0", out: "60" },
  );
  assert.deepEqual(
    {
      start: clipField(xml, "clip-2", "start"),
      end: clipField(xml, "clip-2", "end"),
      in: clipField(xml, "clip-2", "in"),
      out: clipField(xml, "clip-2", "out"),
    },
    { start: "60", end: "150", in: "30", out: "120" },
  );
  assert.deepEqual(
    {
      start: clipField(xml, "clip-3", "start"),
      end: clipField(xml, "clip-3", "end"),
      in: clipField(xml, "clip-3", "in"),
      out: clipField(xml, "clip-3", "out"),
    },
    { start: "150", end: "180", in: "0", out: "30" },
  );

  assert.deepEqual(
    {
      start: clipField(xml, "audio-1", "start"),
      end: clipField(xml, "audio-1", "end"),
      in: clipField(xml, "audio-1", "in"),
      out: clipField(xml, "audio-1", "out"),
    },
    { start: "0", end: "75", in: "0", out: "75" },
  );
  assert.deepEqual(
    {
      start: clipField(xml, "audio-2", "start"),
      end: clipField(xml, "audio-2", "end"),
      in: clipField(xml, "audio-2", "in"),
      out: clipField(xml, "audio-2", "out"),
    },
    { start: "75", end: "150", in: "0", out: "75" },
  );
  assert.deepEqual(
    {
      start: clipField(xml, "audio-3", "start"),
      end: clipField(xml, "audio-3", "end"),
      in: clipField(xml, "audio-3", "in"),
      out: clipField(xml, "audio-3", "out"),
    },
    { start: "150", end: "180", in: "0", out: "30" },
  );
  assert.deepEqual(
    {
      start: clipField(xml, "audio-4", "start"),
      end: clipField(xml, "audio-4", "end"),
      in: clipField(xml, "audio-4", "in"),
      out: clipField(xml, "audio-4", "out"),
    },
    { start: "66", end: "96", in: "0", out: "30" },
  );
});

test("xmeml links each shot's video clipitem to its shot audio clipitem", () => {
  const { plan, durations } = goldenPlan();
  const xml = buildNodeFlowFcpxml(buildNodeFlowEditorCut(plan, { mediaDurations: durations }));
  assert.match(clipBody(xml, "clip-1"), /<link><linkclipref>shotaudio-1<\/linkclipref><\/link>/);
  assert.match(clipBody(xml, "shotaudio-1"), /<link><linkclipref>clip-1<\/linkclipref><\/link>/);
  assert.match(clipBody(xml, "shotaudio-2"), /<link><linkclipref>clip-2<\/linkclipref><\/link>/);
});

test("xmeml declares a reused file once and references it by id afterwards", () => {
  const { plan, durations } = goldenPlan();
  const xml = buildNodeFlowFcpxml(buildNodeFlowEditorCut(plan, { mediaDurations: durations }));
  const fullDeclarations = [...xml.matchAll(/<file id="([^"]+)">[\s\S]*?<\/file>/g)].map(
    (m) => m[1],
  );
  const references = [...xml.matchAll(/<file id="([^"]+)"\/>/g)].map((m) => m[1]);
  assert.equal(fullDeclarations.length, new Set(fullDeclarations).size);
  for (const ref of references) {
    assert.ok(fullDeclarations.includes(ref), `${ref} must be declared before reference`);
  }
});

test("xmeml writes shot and music volume as an Audio Levels filter in dB", () => {
  const { plan, durations } = goldenPlan();
  plan.audio = { ...plan.audio, musicVolume: 0.35 };
  const cut = buildNodeFlowEditorCut(plan, { mediaDurations: durations });
  const xml = buildNodeFlowFcpxml(cut);
  assert.match(clipBody(xml, "audio-1"), /<effectid>audiolevels<\/effectid>/);
  assert.match(clipBody(xml, "audio-1"), /<value>-9\.12<\/value>/);
  assert.doesNotMatch(clipBody(xml, "audio-4"), /<effectid>audiolevels<\/effectid>/);
});

test("xmeml percent-encodes CJK, spaces and reserved characters in pathurl", () => {
  const { plan } = goldenPlan();
  plan.shots[0]!.title = "开场 100% #1";
  const xml = buildNodeFlowFcpxml(buildNodeFlowEditorCut(plan));
  assert.match(xml, /<name>开场-100%-#1\.mp4<\/name>/);
  assert.match(xml, /<pathurl>file:\/\/localhost\/%E5%BC%80%E5%9C%BA-100%25-%231\.mp4<\/pathurl>/);
});

test("xmeml strips control characters and escapes entities in captions", () => {
  const { plan } = goldenPlan();
  plan.shots[0]!.narration = "A & B <C> 😀\u0001";
  const xml = buildNodeFlowFcpxml(buildNodeFlowEditorCut(plan));
  assert.match(xml, /<value>A &amp; B &lt;C&gt; 😀<\/value>/);
  assert.ok(
    ![...xml].some((char) => {
      const code = char.codePointAt(0) ?? 0;
      return code < 0x20 && code !== 0x09 && code !== 0x0a && code !== 0x0d;
    }),
  );
});

test("xmeml captions place start/end on the sequence and 0..duration on the source", () => {
  const { plan } = goldenPlan();
  const cut = buildNodeFlowEditorCut(plan);
  const xml = buildNodeFlowFcpxml(cut);
  const firstCaption = cut.captions[0];
  assert.ok(firstCaption);
  assert.equal(generatorField(xml, "generator-1", "start"), String(firstCaption.startFrames));
  assert.equal(generatorField(xml, "generator-1", "end"), String(firstCaption.endFrames));
  assert.equal(generatorField(xml, "generator-1", "in"), "0");
  assert.equal(
    generatorField(xml, "generator-1", "out"),
    String(firstCaption.endFrames - firstCaption.startFrames),
  );
});
