import assert from "node:assert/strict";
import test from "node:test";
import { createNodeFlowDocument, type NodeFlowNode } from "@repo/shared";
import { flowAgentSuggestions } from "./flow-agent-suggestions";
import { createNodeFlowNode } from "./node-flow";

function canvas(nodes: [NodeFlowNode["type"], string][], edges: [string, string][] = []) {
  const document = createNodeFlowDocument();
  for (const [type, id] of nodes) {
    const node = createNodeFlowNode(type, { x: 0, y: 0 }, { id, title: id });
    document.nodes.push({
      ...node,
      ...(type === "text" && { text: "A brief" }),
      ...(type === "image" && { media: { id, url: `https://cdn.test/${id}` } }),
    });
  }
  for (const [source, target] of edges)
    document.edges.push({ id: `${source}-${target}`, source, target } as never);
  return document;
}
const summary = (...input: Parameters<typeof canvas>) =>
  flowAgentSuggestions(canvas(...input)).map(({ key, node }) => (node ? `${key}:${node.id}` : key));

test("the film editor suggests film work", () => {
  assert.deepEqual(
    flowAgentSuggestions(canvas([["video", "clip"]]), true).map(({ key }) => key),
    ["finishFilm", "tightenFilm", "filmMusic"],
  );
});

test("a film with a character gets checks, a scene change and an ending", () => {
  assert.deepEqual(
    summary(
      [
        ["image", "hero"],
        ["image", "one"],
        ["image", "two"],
        ["video", "clip"],
      ],
      [
        ["hero", "one"],
        ["hero", "two"],
        ["one", "clip"],
        ["two", "clip"],
      ],
    ),
    ["consistency", "night:two", "closing"],
  );
});

test("other canvases get three ideas that only name nodes that exist", () => {
  assert.deepEqual(summary([["image", "photo"]]), ["night:photo", "animate:photo", "nextStep"]);
  assert.deepEqual(summary([["text", "script"]]), ["fromText:script", "nextStep", "titles"]);
  assert.deepEqual(summary([["video", "clip"]]), ["night:clip", "closing", "voiceover"]);
  assert.deepEqual(summary([["audio", "song"]]), ["nextStep", "brief", "titles"]);
});
