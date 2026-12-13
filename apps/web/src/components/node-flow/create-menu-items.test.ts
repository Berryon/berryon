import assert from "node:assert/strict";
import test from "node:test";
import { getPortMenuItems, type NodeFlowMenuNodeType } from "./create-menu-items";

const nodeType = (type: NodeFlowMenuNodeType) => (item: { nodeType: NodeFlowMenuNodeType }) =>
  item.nodeType === type;

test("port menus expose exactly the node types the editor can create", () => {
  const cases: [NodeFlowMenuNodeType, "input" | "output", NodeFlowMenuNodeType[]][] = [
    ["text", "input", ["text", "image"]],
    ["text", "output", ["text", "image", "video", "audio"]],
    ["image", "input", ["text", "image"]],
    ["image", "output", ["text", "image", "video"]],
    ["video", "input", ["text", "image", "video", "audio"]],
    ["video", "output", ["text", "video"]],
    ["audio", "input", ["text"]],
    ["audio", "output", ["video", "text"]],
  ];
  for (const [type, direction, candidates] of cases) {
    assert.deepEqual(
      getPortMenuItems(type, direction).map(({ nodeType: entry }) => entry),
      candidates,
      `${type} ${direction}`,
    );
  }
});

test("every port-menu row maps to a creatable node instead of a dead action", () => {
  const titles: string[] = [];
  for (const type of ["text", "image", "video", "audio"] as const) {
    for (const direction of ["input", "output"] as const) {
      for (const item of getPortMenuItems(type, direction)) {
        assert.ok(item.nodeType, `${type} ${direction} ${item.title}`);
        assert.ok(item.description, `${type} ${direction} ${item.title}`);
        titles.push(item.title);
      }
    }
  }
  for (const dead of ["imageEditor", "videoEdit", "digitalHuman", "threeD"]) {
    assert.equal(titles.includes(dead), false, dead);
  }
});

test("Audio output starts with video", () => {
  const rows = getPortMenuItems("audio", "output");
  assert.equal(rows[0]?.title, "generateVideo");
  assert.equal(rows[0]?.nodeType, "video");
  assert.equal(rows[0]?.icon, "node-video");
});

test("context-specific audio and image-input copy stay distinct", () => {
  const plainAudio = getPortMenuItems("text", "output").find(nodeType("audio"));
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
