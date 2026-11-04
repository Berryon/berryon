import { expect, it } from "vitest";
import { createNodeFlowDocument, type NodeFlowNode, nodeFlowDocumentSchema } from "./node-flow";

function fixture() {
  const node: NodeFlowNode = {
    id: "image",
    type: "image",
    title: "",
    position: { x: 0, y: 0 },
    media: { id: "current", url: "https://img.berryon.art/current.png", width: 1600, height: 900 },
    draft: { prompt: "Saved", count: 1 },
    origin: null,
  };
  return { ...createNodeFlowDocument(), nodes: [node] };
}
it("keeps old documents unchanged and stores observed dimensions independently from canonical media", () => {
  const doc = fixture();
  expect(nodeFlowDocumentSchema.parse(doc)).toEqual(doc);
  expect(nodeFlowDocumentSchema.parse(doc).nodes[0]).not.toHaveProperty("imageDisplayMetadata");
  const canonical = structuredClone(doc.nodes[0].media);
  doc.nodes[0].imageDisplayMetadata = {
    url: "https://img.berryon.art/previous.png",
    width: 200,
    height: 113,
  };
  expect(nodeFlowDocumentSchema.parse(JSON.parse(JSON.stringify(doc)))).toEqual(doc);
  expect(doc.nodes[0].media).toEqual(canonical);
});
it("bounds observed dimensions and uses the canonical resource URL trust boundary", () => {
  const doc = fixture();
  const metadata = { url: doc.nodes[0].media!.url, width: 100000, height: 1 };
  expect(
    nodeFlowDocumentSchema.safeParse({
      ...doc,
      nodes: [{ ...doc.nodes[0], imageDisplayMetadata: metadata }],
    }).success,
  ).toBe(true);
  for (const patch of [
    { width: 0 },
    { width: 1.1 },
    { width: 100001 },
    { height: -1 },
    { height: Infinity },
    { height: NaN },
    { height: 100001 },
    { extra: true },
  ])
    expect(
      nodeFlowDocumentSchema.safeParse({
        ...doc,
        nodes: [{ ...doc.nodes[0], imageDisplayMetadata: { ...metadata, ...patch } }],
      }).success,
    ).toBe(false);
  for (const url of [
    "http://img.berryon.art/image.png",
    "data:image/png;base64,a",
    "blob:https://example.com/id",
    "https://user:secret@example.com/image.png",
  ])
    expect(
      nodeFlowDocumentSchema.safeParse({
        ...doc,
        nodes: [{ ...doc.nodes[0], imageDisplayMetadata: { ...metadata, url } }],
      }).success,
    ).toBe(false);
});
