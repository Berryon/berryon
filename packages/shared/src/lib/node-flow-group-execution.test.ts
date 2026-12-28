import { expect, it } from "vitest";
import { createNodeFlowDocument } from "../schemas/node-flow";
import { planNodeFlowGroupExecution } from "./node-flow-group-execution";

it("can plan a chain on self host without paid tariffs", () => {
  const doc = createNodeFlowDocument();
  for (const id of ["a", "b"])
    doc.nodes.push({
      id,
      type: "image",
      position: { x: 0, y: 0 },
      title: id,
      draft: { count: 1, prompt: "scene" },
      media: null,
      origin: null,
    });
  doc.edges.push({ id: "ab", source: "a", target: "b" });
  const plan = planNodeFlowGroupExecution(
    doc,
    { id: "g", title: "", nodeIds: ["b", "a"] },
    { billingEnabled: false },
  );
  expect(plan).toMatchObject({
    canRun: true,
    totalMicroUsd: 0,
    work: { images: 2 },
    steps: [{ nodeId: "a" }, { nodeId: "b", upstreamNodeIds: ["a"] }],
  });
});
