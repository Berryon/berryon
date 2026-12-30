import assert from "node:assert/strict";
import test from "node:test";
import { createNodeFlowDocument, VIDEO_MODEL_LIST, VIDEO_MODELS } from "@repo/shared";
import { createNodeFlowNode } from "./node-flow";
import { canAnimateShots, quoteShotTable, quoteShotVideoModel } from "./node-flow-shot-cost";
import { createShotTable, placeShotTable, setShotTable } from "./node-flow-shots";

const titles = {
  image: String,
  video: String,
  imageGroup: "Pictures",
  videoGroup: "Clips",
  castSheet: "",
  castReference: "Cast:",
  stillMotion: "Slow",
  silence: "",
  speech: (_speaker: string, line: string) => line,
};

function table(count: number) {
  const document = {
    ...createNodeFlowDocument(),
    nodes: [createNodeFlowNode("text", { x: 0, y: 0 }, { id: "table" })],
  };
  const shots = Array.from({ length: count }, (_, index) => ({
    scene: `Scene ${index}`,
    motion: "",
    line: "",
    speaker: "",
    seconds: 4,
    cast: ["Lin"],
  }));
  return setShotTable(
    document,
    "table",
    createShotTable(
      { cast: [{ name: "Lin", look: "Short hair" }], shots },
      { aspectRatio: "16:9", videoModel: "muse-video-2" },
    ),
  );
}

test("the estimate covers the cast, every picture and every clip, before and after placing", () => {
  const one = quoteShotTable(table(1), "table", { titles });
  const three = quoteShotTable(table(3), "table", { titles });
  assert.ok(one && three);
  const clip = quoteShotVideoModel(VIDEO_MODELS["muse-video-2"], "16:9");
  assert.ok(clip && three - one > 2 * clip * 0.8);
  const document = table(3);
  const placed = placeShotTable(document, "table", { titles });
  assert.ok(!("error" in placed));
  assert.equal(quoteShotTable(document, "table", { titles }), three);
  assert.equal(quoteShotTable(document, "missing", { titles }), null);
});

test("only models that can start from the shot picture in this format are offered", () => {
  const offered = VIDEO_MODEL_LIST.filter((model) => canAnimateShots(model, "9:16"));
  assert.ok(offered.some((model) => model.id === "muse-video-2"));
  for (const model of offered) assert.ok(model.supportedAspectRatios.includes("9:16"));
});
