import assert from "node:assert/strict";
import test from "node:test";
import { getPortMenuItems, type NodeFlowMenuNodeType } from "./create-menu-items";

test("eight observed port menus expose only their basic creation candidates", () => {
  const cases: [NodeFlowMenuNodeType, "input" | "output", NodeFlowMenuNodeType[]][] = [
    ["text", "input", ["text", "image"]],
    ["text", "output", ["text", "image", "video", "audio"]],
    ["image", "input", ["text", "image"]],
    ["image", "output", ["text", "image", "video", "audio"]],
    ["video", "input", ["text", "image", "audio"]],
    ["video", "output", ["text", "audio"]],
    ["audio", "input", ["text"]],
    ["audio", "output", ["video"]],
  ];
  for (const [type, direction, candidates] of cases) {
    assert.deepEqual(
      getPortMenuItems(type, direction).flatMap(({ action }) =>
        action.kind === "create" ? [action.nodeType] : [],
      ),
      candidates,
      `${type} ${direction}`,
    );
  }
});

test("dedicated modes remain unavailable instead of creating ordinary nodes", () => {
  const order = {
    text: ["generateText", "generateImage", "generateVideo", "audio", "threeD"],
    image: [
      "generateText",
      "generateImage",
      "generateVideo",
      "generateAudio",
      "imageEditor",
      "threeD",
    ],
    video: ["generateText", "generateAudio", "videoEdit", "threeD"],
    audio: ["generateVideo", "digitalHuman"],
  };
  const modes = new Set<string>();
  for (const type of ["text", "image", "video", "audio"] as const) {
    assert.deepEqual(
      getPortMenuItems(type, "output").map((item) => item.title),
      order[type],
    );
    for (const item of getPortMenuItems(type, "output")) {
      if (item.action.kind === "unavailable") {
        assert.equal("nodeType" in item.action, false);
        modes.add(item.action.mode);
      }
    }
  }
  assert.deepEqual([...modes].sort(), ["digitalHuman", "imageEditor", "threeD", "videoEdit"]);
});

test("Audio output starts with video and keeps the dedicated user action second", () => {
  const rows = getPortMenuItems("audio", "output");
  assert.equal(rows[0]?.title, "generateVideo");
  assert.deepEqual(rows[0]?.action, { kind: "create", nodeType: "video" });
  assert.equal(rows[1]?.title, "digitalHuman");
  assert.equal(rows[1]?.icon, "output-digital-human");
});

test("context-specific audio and image-input copy stay distinct", () => {
  const plainAudio = getPortMenuItems("text", "output").find((item) => item.title === "audio");
  const generationAudio = getPortMenuItems("video", "input").find(
    (item) => item.title === "generateAudio",
  );
  assert.equal(plainAudio?.description, "audioDescription");
  assert.equal(generationAudio?.description, "generateAudioDescription");
  assert.equal(plainAudio?.icon, "output-audio");
  assert.equal(generationAudio?.icon, "output-audio");
  assert.deepEqual(
    getPortMenuItems("image", "input").map(({ title, description }) => [title, description]),
    [
      ["generateText", "processTextDescription"],
      ["processImage", "processImageDescription"],
    ],
  );
});
