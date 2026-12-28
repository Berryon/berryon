import assert from "node:assert/strict";
import test from "node:test";
import { buildNodeFlowEditorCut, type NodeFlowEditorSound } from "./node-flow-editor-cut";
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

function goldenPlan(): { plan: NodeFlowTimelinePlan; durations: Map<string, NodeFlowEditorSound> } {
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
  const durations = new Map([
    ["https://cdn.test/vo.mp3", { seconds: 1, channels: 1 }],
    ["https://cdn.test/theme.mp3", { seconds: 2.5, channels: 2 }],
    ["https://cdn.test/a.mp4", { seconds: 2, channels: 2 }],
    ["https://cdn.test/b.mp4", { seconds: 5, channels: 1 }],
  ]);
  return { plan, durations };
}

test("golden xmeml has hand-computed start/end/in/out for every item", () => {
  const { plan, durations } = goldenPlan();
  const cut = buildNodeFlowEditorCut(plan, { sounds: durations });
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
      start: clipField(xml, "music-1-1", "start"),
      end: clipField(xml, "music-1-1", "end"),
      in: clipField(xml, "music-1-1", "in"),
      out: clipField(xml, "music-1-1", "out"),
    },
    { start: "0", end: "75", in: "0", out: "75" },
  );
  assert.deepEqual(
    {
      start: clipField(xml, "music-2-1", "start"),
      end: clipField(xml, "music-2-1", "end"),
      in: clipField(xml, "music-2-1", "in"),
      out: clipField(xml, "music-2-1", "out"),
    },
    { start: "75", end: "150", in: "0", out: "75" },
  );
  assert.deepEqual(
    {
      start: clipField(xml, "music-3-1", "start"),
      end: clipField(xml, "music-3-1", "end"),
      in: clipField(xml, "music-3-1", "in"),
      out: clipField(xml, "music-3-1", "out"),
    },
    { start: "150", end: "180", in: "0", out: "30" },
  );
  assert.deepEqual(
    {
      start: clipField(xml, "voiceover-1-1", "start"),
      end: clipField(xml, "voiceover-1-1", "end"),
      in: clipField(xml, "voiceover-1-1", "in"),
      out: clipField(xml, "voiceover-1-1", "out"),
    },
    { start: "66", end: "96", in: "0", out: "30" },
  );
});

test("xmeml gives each source channel its own track and links it to its picture", () => {
  const { plan, durations } = goldenPlan();
  const xml = buildNodeFlowFcpxml(buildNodeFlowEditorCut(plan, { sounds: durations }));
  const audio = xml.slice(xml.indexOf("<audio>\n"));
  const tracks = [...audio.matchAll(/<track>([\s\S]*?)<\/track>/g)].map((track) =>
    [...track[1]!.matchAll(/<clipitem id="([^"]+)"/g)].map((item) => item[1]),
  );
  assert.deepEqual(tracks, [
    ["shotaudio-1-1", "shotaudio-2-1"],
    ["shotaudio-1-2"],
    ["music-1-1", "music-2-1", "music-3-1"],
    ["music-1-2", "music-2-2", "music-3-2"],
    ["voiceover-1-1"],
  ]);
  const links = (id: string) =>
    [
      ...clipBody(xml, id).matchAll(
        /<linkclipref>([^<]+)<\/linkclipref><mediatype>(\w+)<\/mediatype><trackindex>(\d)<\/trackindex><clipindex>(\d)/g,
      ),
    ].map((link) => link.slice(1).join(" "));
  const first = ["clip-1 video 1 1", "shotaudio-1-1 audio 1 1", "shotaudio-1-2 audio 2 1"];
  for (const id of ["clip-1", "shotaudio-1-1", "shotaudio-1-2"]) assert.deepEqual(links(id), first);
  assert.deepEqual(links("clip-2"), ["clip-2 video 1 2", "shotaudio-2-1 audio 1 2"]);
  assert.deepEqual(links("clip-3"), []);
  assert.match(
    clipBody(xml, "shotaudio-1-2"),
    /<sourcetrack><mediatype>audio<\/mediatype><trackindex>2<\/trackindex><\/sourcetrack>/,
  );
  assert.doesNotMatch(clipBody(xml, "voiceover-1-1"), /audiopan/);
});

test("xmeml keeps the size and length of each source file", () => {
  const { plan, durations } = goldenPlan();
  Object.assign(plan.shots[1]!, { width: 720, height: 1280 });
  const xml = buildNodeFlowFcpxml(buildNodeFlowEditorCut(plan, { sounds: durations }));
  const files = [...xml.matchAll(/<file id="[^"]+">([\s\S]*?)<\/file>/g)].map((file) => file[1]!);
  const sizes = files.map((file) => file.match(/<width>(\d+)<\/width><height>(\d+)/)?.slice(1));
  assert.deepEqual(sizes.slice(0, 3), [
    ["1920", "1080"],
    ["720", "1280"],
    ["1920", "1080"],
  ]);
  assert.match(files[1]!, /<duration>150<\/duration>/);
  assert.match(files[2]!, /<media><video>.*<\/video><\/media>/);
});

test("xmeml declares a reused file once and references it by id afterwards", () => {
  const { plan, durations } = goldenPlan();
  const xml = buildNodeFlowFcpxml(buildNodeFlowEditorCut(plan, { sounds: durations }));
  const fullDeclarations = [...xml.matchAll(/<file id="([^"]+)">[\s\S]*?<\/file>/g)].map(
    (m) => m[1],
  );
  const references = [...xml.matchAll(/<file id="([^"]+)"\/>/g)].map((m) => m[1]);
  assert.equal(fullDeclarations.length, new Set(fullDeclarations).size);
  for (const ref of references) {
    assert.ok(fullDeclarations.includes(ref), `${ref} must be declared before reference`);
  }
});

test("xmeml writes shot and music volume as a linear Audio Levels gain", () => {
  const { plan, durations } = goldenPlan();
  plan.audio = { ...plan.audio, musicVolume: 0.35 };
  const cut = buildNodeFlowEditorCut(plan, { sounds: durations });
  const xml = buildNodeFlowFcpxml(cut);
  assert.match(clipBody(xml, "music-1-1"), /<effectid>audiolevels<\/effectid>/);
  assert.match(
    clipBody(xml, "music-1-1"),
    /<valuemin>0<\/valuemin><valuemax>3\.98109<\/valuemax><value>0\.35<\/value>/,
  );
  assert.match(clipBody(xml, "voiceover-1-1"), /<value>1<\/value>/);
  plan.audio.shotAudioVolume = 0;
  const muted = buildNodeFlowFcpxml(buildNodeFlowEditorCut(plan, { sounds: durations }));
  assert.match(clipBody(muted, "shotaudio-1-1"), /<value>0<\/value>/);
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
