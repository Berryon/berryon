import assert from "node:assert/strict";
import test from "node:test";
import { createNodeFlowDocument, type FlowAgentNodeSettings, VIDEO_MODEL_LIST } from "@repo/shared";
import fc from "fast-check";
import { createNodeFlowNode } from "./node-flow";
import { applyFlowAgentOperationsToDocument } from "./node-flow-agent-plan";
import { applyFlowAgentSettings, readFlowAgentSettings } from "./node-flow-agent-settings";
import { NODE_FLOW_IMAGE_MODELS } from "./node-flow-image-models";
import { resolveNodeFlowImageGeneration } from "./node-flow-image-settings";
import { resolveNodeFlowVideoSettings, syncNodeFlowVideoEdges } from "./node-flow-video-settings";

const none = { images: 0, clips: 0 };
const image = () => createNodeFlowNode("image", { x: 0, y: 0 }, { id: "i", prompt: "p" });
const video = () => createNodeFlowNode("video", { x: 0, y: 0 }, { id: "v", prompt: "p" });
const optional = <T>(values: readonly T[]) =>
  fc.option(fc.constantFrom(...values), { nil: undefined });
const ratios = ["1:1", "16:9", "9:16", "4:3", "3:4", "21:9", "7:1"];

test("any accepted image setting can be generated, and any refusal explains itself", () => {
  fc.assert(
    fc.property(
      fc.record<FlowAgentNodeSettings>({
        model: optional([...NODE_FLOW_IMAGE_MODELS.map((model) => model.id), "missing-model"]),
        aspectRatio: optional(ratios),
        resolution: optional(["0.5K", "1K", "2K", "4K", "8K", "720p"]),
        count: optional([1, 2, 3, 4]),
      }),
      (wish) => {
        const node = image();
        const result = applyFlowAgentSettings(node, wish, none);
        if ("error" in result) return assert.ok(result.error.length > 10);
        const read = readFlowAgentSettings({ ...node, draft: result.draft }, 0)!;
        for (const key of ["model", "aspectRatio", "resolution", "count"] as const)
          if (wish[key] !== undefined) assert.equal(read[key], wish[key]);
        assert.doesNotThrow(() => resolveNodeFlowImageGeneration({ draft: result.draft }, 0));
      },
    ),
    { numRuns: 400 },
  );
});

test("any accepted video setting is one the model supports", () => {
  fc.assert(
    fc.property(
      fc.record<FlowAgentNodeSettings>({
        model: optional([...VIDEO_MODEL_LIST.map((model) => model.id), "missing-model"]),
        aspectRatio: optional(ratios),
        resolution: optional(["480p", "720p", "1080p", "4k", "2K"]),
        duration: optional([1, 4, 5, 8, 10, 15, 60]),
        audio: optional([true, false]),
      }),
      fc.nat({ max: 2 }),
      (wish, images) => {
        const node = video();
        const result = applyFlowAgentSettings(node, wish, { images, clips: 0 });
        if ("error" in result) return assert.ok(result.error.length > 10);
        const read = readFlowAgentSettings({ ...node, draft: result.draft }, images)!;
        for (const key of ["model", "aspectRatio", "resolution", "duration"] as const)
          if (wish[key] !== undefined) assert.equal(read[key], wish[key]);
        assert.doesNotThrow(() => resolveNodeFlowVideoSettings({ draft: result.draft }, images));
      },
    ),
    { numRuns: 400 },
  );
});

test("refusals list what the model supports", () => {
  const refused = applyFlowAgentSettings(image(), { aspectRatio: "7:1" }, none);
  assert.match("error" in refused ? refused.error : "", /Supported: .*16:9/);
  for (const [node, wish] of [
    [image(), { duration: 5 }],
    [video(), { count: 2 }],
    [createNodeFlowNode("text", { x: 0, y: 0 }), { aspectRatio: "9:16" }],
  ] as const)
    assert.ok("error" in applyFlowAgentSettings(node, wish, none));
});

test("a vertical film built in one edit keeps its format after nodes are connected", () => {
  const empty = createNodeFlowDocument();
  const { document, result } = applyFlowAgentOperationsToDocument(empty, [
    {
      type: "add_node",
      refId: "key",
      nodeType: "image",
      prompt: "Key",
      settings: { aspectRatio: "9:16" },
    },
    {
      type: "add_node",
      refId: "clip",
      nodeType: "video",
      prompt: "Clip",
      settings: { aspectRatio: "9:16", duration: 8 },
    },
    { type: "connect", source: "key", target: "clip" },
  ]);
  assert.deepEqual(result.warnings, []);
  const clip = syncNodeFlowVideoEdges(empty, document).nodes[1]!;
  assert.equal(clip.draft.video?.aspectRatio, "9:16");
  assert.equal(clip.draft.video?.duration, 8);
  assert.equal(clip.draft.video?.mode, "first-frame");
});

test("new nodes start from the user's defaults", () => {
  const { document } = applyFlowAgentOperationsToDocument(
    createNodeFlowDocument(),
    [{ type: "add_node", refId: "a", nodeType: "image", prompt: "p" }],
    {
      newDraft: () => ({
        count: 2,
        image: { model: "seedream-5-lite", aspectRatio: "1:1", imageSize: "2K" },
      }),
    },
  );
  assert.equal(document.nodes[0]?.draft.image?.model, "seedream-5-lite");
  assert.equal(document.nodes[0]?.draft.count, 2);
  assert.equal(document.nodes[0]?.draft.prompt, "p");
});
