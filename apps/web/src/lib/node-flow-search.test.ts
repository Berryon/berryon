import assert from "node:assert/strict";
import test from "node:test";
import type { NodeFlowNode } from "@repo/shared";
import { createNodeFlowNode } from "./node-flow.ts";
import {
  computeNextIndex,
  getNodeFlowSearchThumbnail,
  getPromptMatchSnippet,
  getSearchEscapeStep,
  matchNodeText,
  matchNodeType,
  NODE_FLOW_SEARCH_TYPES,
  queryNodes,
  splitNodeSearchMatch,
  toggleSearchType,
} from "./node-flow-search.ts";

function node(type: NodeFlowNode["type"], id: string, title: string, prompt: string): NodeFlowNode {
  return createNodeFlowNode(type, { x: 0, y: 0 }, { id, title, prompt });
}

function fixture(): NodeFlowNode[] {
  return [
    node("image", "image-sunset", "Sunset beach", "A calm photo of the ocean at dusk"),
    node("video", "video-camera", "Camera move", "Slow push into the sunset beach"),
    node("text", "text-story", "Story outline", "Write a script about a beach sunset"),
    node("audio", "audio-ocean", "Ocean ambience", "Waves and gulls recorded at the shore"),
    node("image", "image-plain", "Untitled reference", "Product photo on a plain backdrop"),
  ];
}

test("matchNodeText is case-insensitive over title and prompt, ignoring surrounding space", () => {
  const target = node("image", "match-image", "Sunset Beach", "A calm OCEAN photo");
  assert.deepEqual(matchNodeText(target, "  sunset "), { title: true, prompt: false });
  assert.deepEqual(matchNodeText(target, "ocean"), { title: false, prompt: true });
  assert.deepEqual(matchNodeText(target, "Beach"), { title: true, prompt: false });
  assert.deepEqual(matchNodeText(target, "missing"), { title: false, prompt: false });
  assert.deepEqual(matchNodeText(target, "   "), { title: false, prompt: false });
});

test("matchNodeType treats an empty selection as all types", () => {
  const target = node("audio", "match-audio", "Waves", "");
  assert.equal(matchNodeType(target, []), true);
  assert.equal(matchNodeType(target, ["audio", "text"]), true);
  assert.equal(matchNodeType(target, ["image"]), false);
});

test("getPromptMatchSnippet clips context around the first match", () => {
  const prompt = `${"a".repeat(60)}needle${"b".repeat(60)}`;
  const snippet = getPromptMatchSnippet(prompt, "NEEDLE");
  assert.ok(snippet);
  assert.match(snippet, /^…/);
  assert.match(snippet, /…$/);
  assert.ok(snippet.includes("needle"));
  assert.ok(!snippet.includes("a".repeat(60)));

  assert.equal(getPromptMatchSnippet("Short needle text", "needle"), "Short needle text");
  assert.equal(getPromptMatchSnippet("Short needle text", "absent"), null);
  assert.equal(getPromptMatchSnippet("Short needle text", ""), null);
});

test("getPromptMatchSnippet respects explicit context and normalized whitespace", () => {
  assert.equal(
    getPromptMatchSnippet("abcdefghij TARGET klmnopqrst", "target", { before: 5, after: 5 }),
    "…ghij TARGET klmn…",
  );
  assert.equal(
    getPromptMatchSnippet("abc target xyz", "TARGET", { before: 0, after: 0 }),
    "…target…",
  );
  assert.equal(
    getPromptMatchSnippet("line one\ntarget\nline three", "target", { before: 100, after: 100 }),
    "line one target line three",
  );
});

test("splitNodeSearchMatch highlights every case-insensitive occurrence", () => {
  assert.deepEqual(splitNodeSearchMatch("Sun sun SUN", "sun"), [
    { text: "Sun", match: true },
    { text: " ", match: false },
    { text: "sun", match: true },
    { text: " ", match: false },
    { text: "SUN", match: true },
  ]);
  assert.deepEqual(splitNodeSearchMatch("plain text", "absent"), [
    { text: "plain text", match: false },
  ]);
  assert.deepEqual(splitNodeSearchMatch("plain text", ""), [{ text: "plain text", match: false }]);
});

test("queryNodes keeps every type-matching node in document order for an empty query", () => {
  const nodes = fixture();
  const results = queryNodes(nodes, "");
  assert.deepEqual(
    results.map((result) => result.node.id),
    nodes.map((entry) => entry.id),
  );
  for (const result of results) {
    assert.equal(result.titleMatch, false);
    assert.equal(result.promptMatch, false);
    assert.equal(result.promptSnippet, null);
  }
});

test("queryNodes filters by selected types and trims/ignores an empty type list", () => {
  const nodes = fixture();
  const images = queryNodes(nodes, "", ["image"]);
  assert.deepEqual(
    images.map((result) => result.node.type),
    ["image", "image"],
  );
  const mixed = queryNodes(nodes, "", ["text", "audio"]);
  assert.deepEqual(
    mixed.map((result) => result.node.id),
    ["text-story", "audio-ocean"],
  );
  assert.equal(queryNodes(nodes, "", [...NODE_FLOW_SEARCH_TYPES]).length, nodes.length);
});

test("queryNodes ranks title hits before prompt hits and is stable within a rank", () => {
  const nodes = fixture();
  const results = queryNodes(nodes, "sunset");
  assert.deepEqual(
    results.map((result) => result.node.id),
    ["image-sunset", "video-camera", "text-story"],
  );
  assert.deepEqual(
    results.map((result) => result.titleMatch),
    [true, false, false],
  );
  assert.deepEqual(
    results.map((result) => result.promptMatch),
    [false, true, true],
  );
  const promptOnly = results.filter((result) => !result.titleMatch);
  assert.ok(promptOnly[0].promptSnippet?.includes("sunset"));
});

test("queryNodes combines the text query and the type filter", () => {
  const nodes = fixture();
  assert.deepEqual(
    queryNodes(nodes, "beach", ["image"]).map((result) => result.node.id),
    ["image-sunset"],
  );
  assert.deepEqual(queryNodes(nodes, "beach", ["audio"]), []);
  assert.deepEqual(queryNodes(nodes, "no such text", []), []);
});

test("queryNodes is pure: it does not mutate the input nodes or their order", () => {
  const nodes = fixture();
  const snapshot = structuredClone(nodes);
  const results = queryNodes(nodes, "sunset", ["image", "video"]);
  assert.deepEqual(nodes, snapshot);
  assert.equal(results[0].node, nodes[0]);
  assert.deepEqual(
    [...nodes].reverse().map((entry) => entry.id),
    nodes.map((entry) => entry.id).reverse(),
  );
});

test("computeNextIndex wraps in both directions and handles empty lists", () => {
  assert.equal(computeNextIndex(0, 1, 3), 1);
  assert.equal(computeNextIndex(2, 1, 3), 0);
  assert.equal(computeNextIndex(0, -1, 3), 2);
  assert.equal(computeNextIndex(1, -2, 3), 2);
  assert.equal(computeNextIndex(1, 3, 3), 1);
  assert.equal(computeNextIndex(5, 0, 3), 2);
  assert.equal(computeNextIndex(-1, 1, 3), 0);
  assert.equal(computeNextIndex(0, 1, 0), 0);
  assert.equal(computeNextIndex(2, 1, 1), 0);
  assert.equal(computeNextIndex(Number.NaN, Number.NaN, 4), 0);
});

test("getSearchEscapeStep clears the query, then types, then closes", () => {
  assert.equal(getSearchEscapeStep({ query: "sunset", activeTypes: ["image"] }), "clear-query");
  assert.equal(getSearchEscapeStep({ query: "   ", activeTypes: ["image"] }), "clear-types");
  assert.equal(getSearchEscapeStep({ query: "", activeTypes: [] }), "close");
  assert.equal(getSearchEscapeStep({ query: "", activeTypes: ["video", "text"] }), "clear-types");
});

test("toggleSearchType adds, removes and keeps the canonical filter order", () => {
  assert.deepEqual(toggleSearchType([], "video"), ["video"]);
  assert.deepEqual(toggleSearchType(["video", "image"], "text"), ["image", "video", "text"]);
  assert.deepEqual(toggleSearchType(["image", "video"], "image"), ["video"]);
  assert.deepEqual(toggleSearchType([...NODE_FLOW_SEARCH_TYPES], "audio"), [
    "image",
    "video",
    "text",
  ]);
  assert.deepEqual(toggleSearchType([], "video"), ["video"]);
});

test("search thumbnails cover image/video nodes with media only", () => {
  const image = {
    type: "image" as const,
    media: { id: "a", url: "https://img.berryon.art/a.png" },
  };
  const video = {
    type: "video" as const,
    media: { id: "v", url: "https://img.berryon.art/v.mp4" },
  };
  assert.deepEqual(getNodeFlowSearchThumbnail(image), {
    kind: "image",
    url: "https://img.berryon.art/a.png",
  });
  assert.deepEqual(getNodeFlowSearchThumbnail(video), {
    kind: "video",
    url: "https://img.berryon.art/v.mp4",
  });
  assert.equal(getNodeFlowSearchThumbnail({ type: "image", media: null }), null);
  assert.equal(getNodeFlowSearchThumbnail({ type: "video", media: null }), null);
  assert.equal(getNodeFlowSearchThumbnail({ type: "audio", media: null }), null);
  assert.equal(getNodeFlowSearchThumbnail({ type: "text", media: null }), null);
});
