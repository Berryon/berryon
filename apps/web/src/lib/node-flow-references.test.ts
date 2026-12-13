import assert from "node:assert/strict";
import test from "node:test";
import {
  createNodeFlowDocument,
  generateImageSchema,
  type NodeFlowDocument,
  type NodeFlowNode,
  type NodeFlowPromptPart,
  nodeFlowDocumentSchema,
} from "@repo/shared";
import {
  appendNodeFlowReferenceEdge,
  getFrozenNodeFlowReferences,
  getNodeFlowAssetReferences,
  getNodeFlowPromptParts,
  getNodeFlowReferences,
  getNodeFlowUpstreamText,
  previewNodeFlowPrompt,
  projectNodeFlowImagePrompt,
  removeMissingNodeFlowMentions,
  reorderNodeFlowReferences,
  resolveNodeFlowPrompt,
  serializeNodeFlowPrompt,
} from "./node-flow-references.ts";

function node(id: string, type: NodeFlowNode["type"] = "image"): NodeFlowNode {
  return {
    id,
    type,
    title: id,
    position: { x: 0, y: 0 },
    media: type === "image" ? { id, url: `https://img.berryon.ai/${id}.png` } : null,
    draft: { prompt: "Legacy draft", count: 1 },
    origin: null,
  };
}
function graph(): NodeFlowDocument {
  return {
    ...createNodeFlowDocument(),
    nodes: [node("a"), node("b"), node("c"), node("target"), node("other")],
    edges: [
      { id: "ea", source: "a", target: "target" },
      { id: "eb", source: "b", target: "target", order: 2 },
      { id: "ec", source: "c", target: "target", order: 0 },
      { id: "unrelated", source: "a", target: "other", order: 91 },
    ],
  };
}
const mention = (nodeId: string): NodeFlowPromptPart => ({ type: "reference", nodeId });
const asset = (url = "https://img.berryon.ai/asset.png"): NodeFlowPromptPart => ({
  type: "asset",
  assetId: "44444444-4444-4444-8444-444444444444",
  title: "Library image",
  media: { url },
  previewUrl: "https://img.berryon.ai/preview.webp",
});
const target = (document: NodeFlowDocument) => document.nodes.find((item) => item.id === "target")!;

function addFrozenRun(document: NodeFlowDocument) {
  document.runs.push({
    id: "11111111-1111-4111-8111-111111111111",
    nodeId: "other",
    inputs: [{ nodeId: "a", media: { ...document.nodes[0].media! } }],
    taskId: "22222222-2222-4222-8222-222222222222",
    status: "unknown",
    results: [],
    error: "Timeout",
    request: {
      kind: "image",
      input: generateImageSchema.parse({
        projectId: "33333333-3333-4333-8333-333333333333",
        prompt: "Frozen {{Image 1}}",
        referenceImages: [document.nodes[0].media!.url],
      }),
    },
  });
}

test("ordered references put missing orders last, preserve ties, and include empty images", () => {
  const document = graph();
  document.nodes[1].media = null;
  assert.deepEqual(
    getNodeFlowReferences(document, "target").map((reference) => [
      reference.nodeId,
      reference.number,
    ]),
    [
      ["c", 1],
      ["b", 2],
      ["a", 3],
    ],
  );
  assert.equal(getNodeFlowReferences(document, "target")[1].media, null);
  document.edges[1].order = 0;
  assert.deepEqual(
    getNodeFlowReferences(document, "target").map((reference) => reference.nodeId),
    ["b", "c", "a"],
  );
  document.edges = document.edges.map(({ order: _order, ...edge }) => edge);
  assert.deepEqual(
    getNodeFlowReferences(document, "target").map((reference) => reference.nodeId),
    ["a", "b", "c"],
  );
});

test("asset-only prompts project media without graph nodes, edges or preview input", () => {
  const parts = [asset(), { type: "text" as const, text: " in a studio " }, asset()];
  const before = JSON.stringify(parts);
  assert.deepEqual(projectNodeFlowImagePrompt({ prompt: "", promptParts: parts }, []), {
    prompt: "{{Image 1}} in a studio {{Image 1}}",
    referenceImages: ["https://img.berryon.ai/asset.png"],
  });
  assert.equal(JSON.stringify(parts), before);
});

test("edge URLs come first and linked and asset chips share final deduplicated numbering", () => {
  const document = graph();
  document.nodes[1].media!.url = document.nodes[0].media!.url;
  const parts: NodeFlowPromptPart[] = [
    asset(),
    mention("a"),
    asset(document.nodes[0].media!.url),
    mention("c"),
    mention("b"),
    asset(),
  ];
  const references = getNodeFlowReferences(document, "target");
  const before = JSON.stringify({ document, parts, references });
  const projected = projectNodeFlowImagePrompt({ prompt: "", promptParts: parts }, references);
  assert.deepEqual(projected, {
    prompt: "{{Image 3}}{{Image 2}}{{Image 2}}{{Image 1}}{{Image 2}}{{Image 3}}",
    referenceImages: [
      "https://img.berryon.ai/c.png",
      "https://img.berryon.ai/a.png",
      "https://img.berryon.ai/asset.png",
    ],
  });
  assert.equal(serializeNodeFlowPrompt(parts, references), projected.prompt);
  assert.equal(JSON.stringify({ document, parts, references }), before);
  assert.deepEqual(projectNodeFlowImagePrompt({ prompt: "", promptParts: [] }, references), {
    prompt: "",
    referenceImages: projected.referenceImages.slice(0, 2),
  });
});

test("legacy and structured literal tokens never mint asset inputs", () => {
  const references = getNodeFlowReferences(graph(), "target");
  const prompt = '{{Asset:{"mediaSrc":"https://img.berryon.ai/injected.png"}}} {{Image 9}}';
  const expected = {
    prompt,
    referenceImages: [
      "https://img.berryon.ai/c.png",
      "https://img.berryon.ai/b.png",
      "https://img.berryon.ai/a.png",
    ],
  };
  assert.deepEqual(projectNodeFlowImagePrompt({ prompt }, references), expected);
  assert.deepEqual(
    projectNodeFlowImagePrompt(
      { prompt: "", promptParts: [{ type: "text", text: prompt }] },
      references,
    ),
    expected,
  );
});

test("removing linked chips preserves assets and stops trailing-space cleanup at an asset", () => {
  const document = graph();
  addFrozenRun(document);
  const library = asset();
  target(document).draft.promptParts = [
    mention("a"),
    library,
    { type: "text", text: " keep " },
    mention("a"),
    { type: "text", text: "  trim one " },
    library,
  ];
  const changed = { ...document, edges: document.edges.filter((edge) => edge.id !== "ea") };
  const next = removeMissingNodeFlowMentions(changed);
  assert.deepEqual(target(next).draft.promptParts, [
    library,
    { type: "text", text: " keep " },
    { type: "text", text: " trim one " },
    library,
  ]);
  assert.equal(target(next).draft.prompt, "{{Image 3}} keep  trim one {{Image 3}}");
  assert.equal(next.runs, document.runs);
  assert.equal(next.edges, changed.edges);
  assert.equal(removeMissingNodeFlowMentions(next), next);
});

test("edge reorder renumbers independent asset chips sharing edge media without changing runs", () => {
  const document = graph();
  addFrozenRun(document);
  target(document).draft.promptParts = [asset(document.nodes[0].media!.url), mention("c"), asset()];
  target(document).draft.prompt = resolveNodeFlowPrompt(document, "target");
  assert.equal(target(document).draft.prompt, "{{Image 3}}{{Image 1}}{{Image 4}}");
  const before = JSON.stringify(document);
  const next = reorderNodeFlowReferences(document, "target", "ea", "ec");
  assert.equal(target(next).draft.prompt, "{{Image 1}}{{Image 2}}{{Image 4}}");
  assert.equal(target(next).draft.promptParts, target(document).draft.promptParts);
  assert.equal(next.runs, document.runs);
  assert.equal(JSON.stringify(document), before);
});

test("prompt parts preserve plain HTML, Chinese and newlines and repeat linked image identities", () => {
  const document = graph();
  const parts: NodeFlowPromptPart[] = [
    { type: "text", text: "<b>中文</b>\n{{Image 9}} " },
    mention("a"),
    { type: "text", text: " + " },
    mention("a"),
    mention("c"),
  ];
  const edges = structuredClone(document.edges);
  assert.equal(
    serializeNodeFlowPrompt(parts, getNodeFlowReferences(document, "target")),
    "<b>中文</b>\n{{Image 9}} {{Image 3}} + {{Image 3}}{{Image 1}}",
  );
  const withoutChip = parts.filter((part) => part.type === "text");
  assert.equal(
    serializeNodeFlowPrompt(withoutChip, getNodeFlowReferences(document, "target")),
    "<b>中文</b>\n{{Image 9}}  + ",
  );
  assert.deepEqual(document.edges, edges, "Deleting a prompt chip never deletes graph connections");
  assert.deepEqual(getNodeFlowPromptParts(target(document)), [
    { type: "text", text: "Legacy draft" },
  ]);
  assert.equal(resolveNodeFlowPrompt(document, "target"), "Legacy draft");
  target(document).draft.promptParts = [];
  assert.deepEqual(getNodeFlowPromptParts(target(document)), []);
  assert.equal(resolveNodeFlowPrompt(document, "target"), "");
});

test("reordering image attachments renumbers all mentions without moving edges or changing paid snapshots", () => {
  const document = graph();
  addFrozenRun(document);
  target(document).draft.promptParts = [
    mention("a"),
    { type: "text", text: " + " },
    mention("c"),
    mention("a"),
  ];
  target(document).draft.prompt = resolveNodeFlowPrompt(document, "target");
  const before = JSON.stringify(document);
  const next = reorderNodeFlowReferences(document, "target", "ea", "ec");
  assert.equal(JSON.stringify(document), before);
  assert.deepEqual(
    next.edges.map((edge) => edge.id),
    document.edges.map((edge) => edge.id),
  );
  assert.deepEqual(
    getNodeFlowReferences(next, "target").map((reference) => reference.nodeId),
    ["a", "c", "b"],
  );
  assert.equal(target(next).draft.prompt, "{{Image 1}} + {{Image 2}}{{Image 1}}");
  assert.deepEqual(target(next).draft.promptParts, target(document).draft.promptParts);
  assert.equal(next.runs, document.runs);
  assert.equal(next.edges[3], document.edges[3]);
  assert.equal(next.revision, document.revision);
  assert.equal(nodeFlowDocumentSchema.safeParse(next).success, true);
  assert.equal(reorderNodeFlowReferences(next, "target", "ea", "ea"), next);
});

test("reordering without prompt parts leaves the legacy prompt untouched", () => {
  const document = graph();
  target(document).draft.prompt = "Literal {{Image 3}}";
  const next = reorderNodeFlowReferences(document, "target", "eb", "ec");
  assert.equal(target(next).draft.prompt, "Literal {{Image 3}}");
  assert.equal(Object.hasOwn(target(next).draft, "promptParts"), false);
});

test("removing a linked edge removes every matching chip, renumbers surviving chips, and keeps runs", () => {
  const document = graph();
  addFrozenRun(document);
  target(document).draft.promptParts = [
    mention("c"),
    { type: "text", text: "中\n" },
    mention("a"),
    mention("c"),
  ];
  target(document).draft.prompt = resolveNodeFlowPrompt(document, "target");
  const changed = { ...document, edges: document.edges.filter((edge) => edge.id !== "ec") };
  assert.throws(() => resolveNodeFlowPrompt(changed, "target"), /missingReference/);
  const next = removeMissingNodeFlowMentions(changed);
  assert.deepEqual(target(next).draft.promptParts, [{ type: "text", text: "中\n" }, mention("a")]);
  assert.equal(target(next).draft.prompt, "中\n{{Image 2}}");
  assert.equal(next.runs, document.runs);
  assert.deepEqual(next.runs, document.runs);
  assert.equal(removeMissingNodeFlowMentions(next), next);
});

test("empty or replaced source media retains chips bound to node identity", () => {
  const document = graph();
  target(document).draft.promptParts = [mention("b")];
  target(document).draft.prompt = resolveNodeFlowPrompt(document, "target");
  document.nodes[1].media = null;
  assert.equal(resolveNodeFlowPrompt(document, "target"), "{{Image 2}}");
  assert.equal(removeMissingNodeFlowMentions(document), document);
  const reordered = reorderNodeFlowReferences(document, "target", "eb", "ec");
  assert.equal(target(reordered).draft.prompt, "{{Image 1}}");
  document.nodes[1].media = { id: "replacement", url: "https://img.berryon.ai/replacement.png" };
  assert.equal(getNodeFlowReferences(document, "target")[1].media?.id, "replacement");
  assert.equal(resolveNodeFlowPrompt(document, "target"), "{{Image 2}}");
});

test("text mentions inline text while unlinked, deleted, and video mentions remain explicit errors", () => {
  const document = graph();
  assert.throws(
    () => serializeNodeFlowPrompt([mention("missing")], getNodeFlowReferences(document, "target")),
    /missingReference/,
  );
  const deleted = { ...document, nodes: document.nodes.filter((item) => item.id !== "b") };
  const unresolved = getNodeFlowReferences(deleted, "target").find((item) => item.nodeId === "b")!;
  assert.equal(unresolved.type, null);
  assert.throws(
    () => serializeNodeFlowPrompt([mention("b")], getNodeFlowReferences(deleted, "target")),
    /missingReference/,
  );

  const withText = graph();
  withText.nodes.push({ ...node("note", "text"), text: "Crimson silk" });
  withText.edges.push({ id: "note", source: "note", target: "target", order: 0 });
  const textRefs = getNodeFlowReferences(withText, "target");
  assert.equal(serializeNodeFlowPrompt([mention("note")], textRefs), "Crimson silk");
  assert.throws(
    () => reorderNodeFlowReferences(withText, "target", "note", "ea"),
    /unsupportedInputType/,
  );

  const unsupported = graph();
  unsupported.nodes.push(node("unsupported", "video"));
  unsupported.edges.push({
    id: "unsupported",
    source: "unsupported",
    target: "target",
    order: 0,
  });
  const refs = getNodeFlowReferences(unsupported, "target");
  assert.equal(
    refs.some((item) => item.nodeId === "unsupported"),
    true,
  );
  assert.deepEqual(
    refs.filter((item) => item.type === "image").map((item) => item.number),
    [1, 2, 3],
  );
  assert.throws(
    () => serializeNodeFlowPrompt([mention("unsupported")], refs),
    /unsupportedInputType/,
  );
  assert.throws(
    () => reorderNodeFlowReferences(unsupported, "target", "unsupported", "ea"),
    /unsupportedInputType/,
  );
  assert.throws(
    () => reorderNodeFlowReferences(document, "target", "missing", "ea"),
    /missingReference/,
  );
});

test("serialized prompt capacity is checked after expanding image labels", () => {
  const document = graph();
  const refs = getNodeFlowReferences(document, "target");
  assert.equal(
    serializeNodeFlowPrompt([{ type: "text", text: "文".repeat(12_000) }], refs).length,
    12_000,
  );
  assert.throws(
    () => serializeNodeFlowPrompt([{ type: "text", text: "x".repeat(11_990) }, mention("a")], refs),
    /promptTooLong/,
  );
});

test("attachment removal clears repeated mentions and one following ASCII space per chip", () => {
  const document = graph();
  addFrozenRun(document);
  target(document).draft.promptParts = [
    mention("a"),
    { type: "text", text: " 与 " },
    mention("b"),
    { type: "text", text: " 再次 " },
    mention("a"),
    { type: "text", text: " " },
  ];
  target(document).draft.prompt = resolveNodeFlowPrompt(document, "target");
  const before = JSON.stringify(document);
  const changed = { ...document, edges: document.edges.filter((edge) => edge.id !== "ea") };
  const next = removeMissingNodeFlowMentions(changed);
  assert.equal(target(next).draft.prompt, "与 {{Image 2}} 再次 ");
  assert.equal(
    target(next).draft.promptParts?.filter(
      (part) => part.type === "reference" && part.nodeId === "a",
    ).length,
    0,
  );
  assert.equal(JSON.stringify(document), before);
  assert.equal(next.runs, document.runs);
  assert.equal(removeMissingNodeFlowMentions(next), next);
});

test("attachment cleanup preserves extra spaces, newlines, tabs and non-ASCII whitespace", () => {
  for (const [following, expected] of [
    [" one", "one"],
    ["  two", " two"],
    ["   three", "  three"],
    [" \nnext", "\nnext"],
    ["\n next", "\n next"],
    ["\t next", "\t next"],
    ["\u00a0 next", "\u00a0 next"],
    ["直接", "直接"],
  ]) {
    const document = graph();
    target(document).draft.promptParts = [
      { type: "text", text: "  prefix " },
      mention("a"),
      { type: "text", text: following },
    ];
    document.edges = document.edges.filter((edge) => edge.id !== "ea");
    const next = removeMissingNodeFlowMentions(document);
    assert.equal(target(next).draft.prompt, `  prefix ${expected}`);
  }
  const document = graph();
  target(document).draft.promptParts = [
    mention("a"),
    { type: "text", text: "" },
    { type: "text", text: " " },
    { type: "text", text: " untouched" },
  ];
  document.edges = document.edges.filter((edge) => edge.id !== "ea");
  assert.equal(target(removeMissingNodeFlowMentions(document)).draft.prompt, " untouched");
});

const slot = (number: number): NodeFlowPromptPart => ({ type: "image-slot", number });

test("unbound image slots serialize without URLs and resolve only through current ordered image inputs", () => {
  const parts = [slot(1), { type: "text" as const, text: " <b>中</b>\n" }, slot(14)];
  const before = JSON.stringify(parts);
  assert.deepEqual(projectNodeFlowImagePrompt({ prompt: "", promptParts: parts }, []), {
    prompt: "{{Image 1}} <b>中</b>\n{{Image 14}}",
    referenceImages: [],
  });
  const document = graph();
  document.nodes[1].media!.url = document.nodes[2].media!.url;
  const projected = projectNodeFlowImagePrompt(
    { prompt: "", promptParts: [slot(2), slot(3), slot(14)] },
    getNodeFlowReferences(document, "target"),
  );
  assert.deepEqual(projected, {
    prompt: "{{Image 1}}{{Image 2}}{{Image 14}}",
    referenceImages: [document.nodes[2].media!.url, document.nodes[0].media!.url],
  });
  assert.equal(JSON.stringify(parts), before);
  assert.deepEqual(
    projectNodeFlowImagePrompt({ prompt: "", promptParts: [slot(2), asset()] }, []),
    { prompt: "{{Image 2}}{{Image 1}}", referenceImages: ["https://img.berryon.ai/asset.png"] },
  );
});

test("reordering resolved slots preserves old source identity while unbound slots stay numbered", () => {
  const document = graph();
  addFrozenRun(document);
  target(document).draft.promptParts = [slot(3), mention("a"), slot(1), slot(14)];
  target(document).draft.prompt = resolveNodeFlowPrompt(document, "target");
  const before = JSON.stringify(document);
  const next = reorderNodeFlowReferences(document, "target", "ea", "ec");
  assert.deepEqual(target(next).draft.promptParts, [slot(1), mention("a"), slot(2), slot(14)]);
  assert.equal(target(next).draft.prompt, "{{Image 1}}{{Image 1}}{{Image 2}}{{Image 14}}");
  assert.equal(next.runs, document.runs);
  assert.equal(JSON.stringify(document), before);
  assert.equal(
    target(next).draft.promptParts?.some(
      (part) => part.type === "reference" && part.nodeId === "c",
    ),
    false,
  );
});

test("removal drops every resolved slot for the lost source and renumbers surviving identities", () => {
  const document = graph();
  addFrozenRun(document);
  target(document).draft.promptParts = [
    slot(1),
    { type: "text", text: " 与 " },
    slot(3),
    { type: "text", text: " 再次 " },
    slot(1),
    { type: "text", text: " " },
    slot(14),
  ];
  const next = removeMissingNodeFlowMentions(
    { ...document, edges: document.edges.filter((edge) => edge.id !== "ec") },
    document,
  );
  assert.deepEqual(target(next).draft.promptParts, [
    { type: "text", text: "与 " },
    slot(2),
    { type: "text", text: " 再次 " },
    { type: "text", text: "" },
    slot(14),
  ]);
  assert.equal(target(next).draft.prompt, "与 {{Image 2}} 再次 {{Image 14}}");
  assert.equal(next.runs, document.runs);
  assert.equal(removeMissingNodeFlowMentions(next), next);
});

test("resolved slot removal consumes one ASCII space only, while empty sources and unresolved slots survive", () => {
  for (const [text, expected] of [
    [" one", "one"],
    ["  two", " two"],
    [" \nnext", "\nnext"],
    ["\n next", "\n next"],
    ["\t next", "\t next"],
  ]) {
    const document = graph();
    target(document).draft.promptParts = [slot(1), { type: "text", text }, slot(14)];
    const next = removeMissingNodeFlowMentions(
      { ...document, edges: document.edges.filter((edge) => edge.id !== "ec") },
      document,
    );
    assert.equal(target(next).draft.prompt, `${expected}{{Image 14}}`);
  }
  const document = graph();
  target(document).draft.promptParts = [slot(1), slot(14)];
  target(document).draft.prompt = resolveNodeFlowPrompt(document, "target");
  const noMedia = {
    ...document,
    nodes: document.nodes.map((item) => (item.id === "c" ? { ...item, media: null } : item)),
  };
  const unchanged = removeMissingNodeFlowMentions(noMedia, document);
  assert.deepEqual(target(unchanged).draft.promptParts, [slot(1), slot(14)]);
});

test("effective asset references dedupe against edge inputs and each other", () => {
  const document = graph();
  const assetPart = asset("https://img.berryon.ai/asset.png");
  const duplicateEdge = asset("https://img.berryon.ai/a.png");
  const duplicateSelf: NodeFlowPromptPart = {
    type: "asset",
    assetId: "55555555-5555-4555-8555-555555555555",
    title: "Library image",
    media: { url: "https://img.berryon.ai/asset.png" },
  };
  target(document).draft = {
    ...target(document).draft,
    prompt: "@a and library",
    promptParts: [{ type: "text", text: "" }, duplicateEdge, assetPart, duplicateSelf],
  };
  const references = getNodeFlowReferences(document, "target");
  assert.deepEqual(
    getNodeFlowAssetReferences(target(document).draft, references).map((reference) => [
      reference.assetId,
      reference.media.id,
      reference.media.url,
    ]),
    [
      [
        "44444444-4444-4444-8444-444444444444",
        "44444444-4444-4444-8444-444444444444",
        "https://img.berryon.ai/asset.png",
      ],
    ],
  );
});

test("appended references keep the existing effective order and land last", () => {
  const document = graph();
  // effective image order: ec(order 0), eb(order 2), ea(unordered => last)
  assert.deepEqual(
    getNodeFlowReferences(document, "target").map((reference) => reference.edgeId),
    ["ec", "eb", "ea"],
  );
  const appended = appendNodeFlowReferenceEdge(document, "target", "c", "new-edge");
  assert.deepEqual(
    getNodeFlowReferences(appended, "target").map((reference) => reference.edgeId),
    ["ec", "eb", "ea", "new-edge"],
  );
  const orders = new Map(appended.edges.map((edge) => [edge.id, edge.order]));
  assert.equal(orders.get("ec"), 0);
  assert.equal(orders.get("eb"), 1);
  assert.equal(orders.get("ea"), 2);
  assert.equal(orders.get("new-edge"), 3);
  assert.equal(orders.get("unrelated"), 91);
  assert.equal(appended.edges.length, document.edges.length + 1);
  // The input graph is untouched.
  assert.deepEqual(
    getNodeFlowReferences(document, "target").map((reference) => reference.edgeId),
    ["ec", "eb", "ea"],
  );
});

test("appended references normalize deletion gaps before appending", () => {
  const document = graph();
  document.edges = document.edges.map((edge) =>
    edge.id === "ea" ? { ...edge, order: 0 } : edge.id === "ec" ? { ...edge, order: 3 } : edge,
  );
  document.nodes.push(node("d"));
  const appended = appendNodeFlowReferenceEdge(document, "target", "d", "new-edge");
  const orders = new Map(appended.edges.map((edge) => [edge.id, edge.order]));
  // effective order before append: ea(0), eb(2), ec(3) => normalized ea 0, eb 1, ec 2, new 3
  assert.equal(orders.get("ea"), 0);
  assert.equal(orders.get("eb"), 1);
  assert.equal(orders.get("ec"), 2);
  assert.equal(orders.get("new-edge"), 3);
  assert.equal(nodeFlowDocumentSchema.safeParse(appended).success, true);
});

test("invalid composer projections return hints, including excessive upstream text", () => {
  const document = graph();
  document.nodes[0] = { ...node("a", "text"), text: "x".repeat(12000) };
  const refs = getNodeFlowReferences(document, "target");
  assert.equal(previewNodeFlowPrompt({ prompt: "x" }, refs).error, "promptTooLong");
  assert.equal(
    previewNodeFlowPrompt({ prompt: "", promptParts: [mention("gone")] }, refs).error,
    "missingReference",
  );
});

test("frozen text mentions and media numbers come from the run snapshot", () => {
  const document = graph();
  const refs = getFrozenNodeFlowReferences(document, {
    inputs: [
      { nodeId: "a", mediaType: "video", media: document.nodes[0].media! },
      { nodeId: "b", mediaType: "image", media: document.nodes[1].media! },
      { nodeId: "c", mediaType: "image", media: document.nodes[2].media! },
    ],
    textInputs: [{ nodeId: "gone", text: "saved script" }],
  });
  assert.deepEqual(
    refs.map((ref) => ref.number),
    [1, 1, 2, 1],
  );
  assert.equal(
    previewNodeFlowPrompt({ prompt: "", promptParts: [mention("gone")] }, refs).prompt,
    "saved script",
  );
});

test("TTS uses trimmed upstream scripts in edge order, ignoring blank scripts", () => {
  const document = graph();
  document.nodes[0] = { ...node("a", "text"), text: " last " };
  document.nodes[1] = { ...node("b", "text"), text: " " };
  document.nodes[2] = { ...node("c", "text"), text: " first " };
  assert.equal(getNodeFlowUpstreamText(document, "target"), "first\n\nlast");
});
