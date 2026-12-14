import assert from "node:assert/strict";
import test from "node:test";
import {
  createNodeFlowDocument,
  type NodeFlowPromptPart,
  nodeFlowDocumentSchema,
} from "@repo/shared";
import {
  applyNodeFlowTask,
  beginNodeFlowRun,
  createNodeFlowNode,
  createNodeFlowRun,
  editIdleNodeFlow,
  restoreNodeFlowDocument,
} from "./node-flow.ts";
import { copyNodeFlowSelection } from "./node-flow-editor-actions.ts";
import { resolveNodeFlowImageGeneration } from "./node-flow-image-settings.ts";
import { getNodeFlowReferences, projectNodeFlowImagePrompt } from "./node-flow-references.ts";

const projectId = "00000000-0000-4000-8000-000000000001";
const imageUrl = "https://img.berryon.ai/library-image.png";
const asset = (url = imageUrl): Extract<NodeFlowPromptPart, { type: "asset" }> => ({
  type: "asset",
  assetId: crypto.randomUUID(),
  title: "Library image",
  media: { url, width: 1200, height: 630 },
  previewUrl: "https://img.berryon.ai/library-preview.webp",
});
function assetDocument() {
  const document = createNodeFlowDocument();
  document.nodes = [createNodeFlowNode("image", { x: 0, y: 0 }, { id: "target", count: 2 })];
  document.nodes[0].draft.promptParts = [asset(), { type: "text", text: " in a studio" }];
  document.nodes[0].draft.prompt = "{{Image 1}} in a studio";
  return document;
}

test("asset-only image runs keep inputs independent of graph dependencies and previews", () => {
  const document = assetDocument();
  const before = structuredClone(document);
  const run = createNodeFlowRun(document, "target", projectId);
  assert.equal(run.request.kind, "image");
  if (run.request.kind !== "image") throw new Error("Wrong request kind");
  assert.deepEqual(run.inputs, []);
  assert.deepEqual(run.request.input.referenceImages, [imageUrl]);
  assert.equal(run.request.input.prompt, "{{Image 1}} in a studio");
  assert.deepEqual(document, before);
  assert.equal(nodeFlowDocumentSchema.safeParse(beginNodeFlowRun(document, run)).success, true);

  const completed = applyNodeFlowTask(beginNodeFlowRun(document, run), run.id, {
    id: crypto.randomUUID(),
    projectId,
    status: "succeeded",
    errorMessage: null,
    results: [0, 1].map((index) => ({
      mediaId: crypto.randomUUID(),
      mediaType: "image",
      url: `https://img.berryon.ai/library-result-${index}.png`,
    })),
  });
  assert.equal(completed.nodes.length, 1);
  assert.deepEqual(completed.edges, []);
  assert.deepEqual(completed.nodes[0].draft.promptParts, before.nodes[0].draft.promptParts);
  assert.deepEqual(
    completed.nodes[0].resultHistory?.[0].mediaIds,
    completed.runs[0].results.map((result) => result.mediaId),
  );
});

test("quote and request count edge and asset URLs once in the same order", () => {
  const document = assetDocument();
  const source = createNodeFlowNode(
    "image",
    { x: -400, y: 0 },
    {
      id: "source",
      media: { id: "source-media", url: imageUrl },
    },
  );
  document.nodes.push(source);
  document.edges.push({ id: "input", source: "source", target: "target" });
  const target = document.nodes[0];
  target.draft.image = {
    model: "gpt-image-2",
    aspectRatio: "auto",
    imageSize: "1K",
    quality: "medium",
  };
  target.draft.promptParts = [
    asset("https://img.berryon.ai/second.png"),
    { type: "reference", nodeId: "source" },
    asset(imageUrl),
    asset("https://img.berryon.ai/second.png"),
  ];
  const projected = projectNodeFlowImagePrompt(
    target.draft,
    getNodeFlowReferences(document, "target"),
  );
  const quote = resolveNodeFlowImageGeneration(target, projected.referenceImages.length);
  const run = createNodeFlowRun(document, "target", projectId);
  assert.equal(run.request.kind, "image");
  if (run.request.kind !== "image") throw new Error("Wrong request kind");
  assert.deepEqual(run.request.input, {
    projectId,
    ...quote.input,
    prompt: "{{Image 2}}{{Image 1}}{{Image 1}}{{Image 2}}",
    referenceImages: [imageUrl, "https://img.berryon.ai/second.png"],
  });
  assert.deepEqual(
    run.inputs.map((input) => input.nodeId),
    ["source"],
  );
});

test("asset URLs obey the same model cap and duplicate URLs do not consume extra slots", () => {
  const document = assetDocument();
  const target = document.nodes[0];
  target.draft.image = {
    model: "ideogram-4.5",
    aspectRatio: "auto",
    imageSize: "1K",
    quality: "medium",
  };
  target.draft.promptParts = Array.from({ length: 6 }, (_, index) =>
    asset(`https://img.berryon.ai/asset-${index}.png`),
  );
  const before = structuredClone(document);
  assert.throws(() => createNodeFlowRun(document, "target", projectId), /tooManyInputs/);
  assert.deepEqual(document, before);
  target.draft.promptParts[5] = asset("https://img.berryon.ai/asset-0.png");
  const run = createNodeFlowRun(document, "target", projectId);
  assert.equal(run.request.kind, "image");
  if (run.request.kind !== "image") throw new Error("Wrong request kind");
  assert.equal(run.request.input.referenceImages?.length, 5);
});

test("unknown recovery retains the frozen asset URL and rejects edits to the active draft", () => {
  const document = assetDocument();
  const run = createNodeFlowRun(document, "target", projectId);
  const active = beginNodeFlowRun(document, run);
  assert.equal(
    editIdleNodeFlow(active, (value) => ({
      ...value,
      nodes: value.nodes.map((node) => ({
        ...node,
        draft: { ...node.draft, promptParts: [asset("https://img.berryon.ai/replaced.png")] },
      })),
    })),
    active,
  );
  const restored = restoreNodeFlowDocument(nodeFlowDocumentSchema.parse(active));
  assert.equal(restored.runs[0].status, "unknown");
  assert.equal(restored.runs[0].id, run.id);
  assert.deepEqual(restored.runs[0].request, run.request);
});

test("copy remaps linked references while preserving independent asset identity and media", () => {
  const document = assetDocument();
  document.nodes.push(
    createNodeFlowNode(
      "image",
      { x: -400, y: 0 },
      {
        id: "source",
        media: { id: "media", url: imageUrl },
      },
    ),
  );
  document.edges.push({ id: "edge", source: "source", target: "target" });
  document.nodes[0].draft.promptParts!.push({ type: "reference", nodeId: "source" });
  const copied = copyNodeFlowSelection(document, document, ["target", "source"]);
  const [targetCopy, sourceCopy] = copied.nodeIds;
  const copiedParts = copied.document.nodes.find((node) => node.id === targetCopy)!.draft
    .promptParts!;
  assert.deepEqual(copiedParts[0], document.nodes[0].draft.promptParts![0]);
  assert.notEqual(copiedParts[0], document.nodes[0].draft.promptParts![0]);
  assert.deepEqual(copiedParts.at(-1), { type: "reference", nodeId: sourceCopy });
});

test("video runs resolve @Asset slots into reference frames and preserve provenance", () => {
  const document = assetDocument();
  document.nodes[0].type = "video";
  const run = createNodeFlowRun(document, "target", projectId);
  assert.equal(run.request.kind, "video");
  if (run.request.kind !== "video") throw new Error("Expected video request");
  assert.equal(run.request.input.startImage, imageUrl);
  assert.deepEqual(run.promptParts, document.nodes[0].draft.promptParts);
});
