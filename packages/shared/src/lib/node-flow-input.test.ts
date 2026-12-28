import { expect, it } from "vitest";
import { createNodeFlowDocument } from "../schemas/node-flow";
import { buildNodeFlowSubmission } from "./node-flow-input";

it("uses the allocated attempt and project identities", () => {
  const doc = createNodeFlowDocument();
  doc.nodes.push({
    id: "a",
    type: "image",
    position: { x: 0, y: 0 },
    title: "A",
    draft: { count: 1, prompt: " scene " },
    media: null,
    origin: null,
  });
  const projectId = crypto.randomUUID(),
    id = crypto.randomUUID();
  expect(buildNodeFlowSubmission(doc, "a", projectId, id)).toMatchObject({
    id,
    nodeId: "a",
    request: { kind: "image", input: { projectId, prompt: "scene" } },
  });
});
