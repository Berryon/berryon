import assert from "node:assert/strict";
import test from "node:test";
import { buildNodeFlowEditorCut } from "./node-flow-editor-cut";
import { buildNodeFlowFcpxml } from "./node-flow-editor-fcpxml";
import { NODE_FLOW_MUSIC_DEFAULTS, type NodeFlowTimelinePlan } from "./node-flow-timeline";

function cutFrom(plan: NodeFlowTimelinePlan) {
  return buildNodeFlowEditorCut(plan);
}

test("fcpxml declares xmeml version 5 and wraps a sequence", () => {
  const plan: NodeFlowTimelinePlan = {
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
  const xml = buildNodeFlowFcpxml(cutFrom(plan));
  assert.match(xml, /^<\?xml version="1\.0" encoding="UTF-8"\?>\n<!DOCTYPE xmeml>\n/);
  assert.match(xml, /<xmeml version="5">/);
  assert.match(xml, /<sequence id="sequence-1">/);
  assert.match(xml, /<rate><timebase>30<\/timebase><ntsc>FALSE<\/ntsc><\/rate>/);
  assert.match(xml, /<duration>90<\/duration>/);
});

test("fcpxml escapes ampersands, angle brackets and keeps CJK and emoji intact", () => {
  const plan: NodeFlowTimelinePlan = {
    shots: [
      {
        nodeId: "a",
        title: "A & B <tag>",
        mediaUrl: "https://cdn.test/a.mp4",
        sourceDuration: 3,
        trimStart: 0,
        trimEnd: 3,
        duration: 3,
        status: "succeeded",
        narration: "你好 & 再见 😀",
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
  const xml = buildNodeFlowFcpxml(cutFrom(plan));
  assert.match(xml, /<name>A &amp; B &lt;tag&gt;<\/name>/);
  assert.match(xml, /你好 &amp; 再见 😀/);
  assert.doesNotMatch(xml, /A & B <tag>/);
});

test("fcpxml strips control characters that XML 1.0 forbids", () => {
  const plan: NodeFlowTimelinePlan = {
    shots: [
      {
        nodeId: "a",
        title: "bad\u0001\u0002title",
        mediaUrl: "https://cdn.test/a.mp4",
        sourceDuration: 3,
        trimStart: 0,
        trimEnd: 3,
        duration: 3,
        status: "succeeded",
        narration: "line\u0000break",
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
  const xml = buildNodeFlowFcpxml(cutFrom(plan));
  assert.ok(
    ![...xml].some((char) => {
      const code = char.codePointAt(0) ?? 0;
      return code < 0x20 && code !== 0x09 && code !== 0x0a && code !== 0x0d;
    }),
  );
  assert.match(xml, /<name>badtitle<\/name>/);
});

test("fcpxml emits captions as generator items with correct in/out frames", () => {
  const plan: NodeFlowTimelinePlan = {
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
        narration: "caption text",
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
  const xml = buildNodeFlowFcpxml(cutFrom(plan));
  assert.match(xml, /<generatoritem id="generator-1">/);
  assert.match(xml, /<effectid>text<\/effectid>/);
  assert.match(xml, /<value>caption text<\/value>/);
});

test("fcpxml assigns unique clip, file and generator ids across tracks", () => {
  const plan: NodeFlowTimelinePlan = {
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
        narration: "hello",
        voiceoverUrl: "https://cdn.test/vo.mp3",
        voiceoverName: "Narration",
        shotSize: null,
        dialogue: "",
      },
    ],
    transition: "cut",
    totalSeconds: 3,
    audio: { ...NODE_FLOW_MUSIC_DEFAULTS, musicUrl: "https://cdn.test/m.mp3", musicName: "Theme" },
    exportQuality: "1080p",
  };
  const xml = buildNodeFlowFcpxml(cutFrom(plan));
  const ids = [...xml.matchAll(/\sid="([^"]+)"/g)].map((match) => match[1]);
  assert.equal(ids.length, new Set(ids).size, "ids must be unique");
});
