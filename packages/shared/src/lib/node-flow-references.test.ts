import { expect, it } from "vitest";
import { projectNodeFlowPrompt } from "./node-flow-references";

it("deduplicates images and adds unmentioned text once", () => {
  const base = {
    title: "",
    number: 1,
    edgeId: "e",
    nodeId: "a",
    media: { id: "a", url: "https://img.berryon.ai/a.png" },
  };
  expect(
    projectNodeFlowPrompt({ prompt: "scene" }, [
      { ...base, type: "image" },
      { ...base, type: "image", nodeId: "b" },
      { ...base, type: "text", nodeId: "t", text: "dusk", media: null },
    ]),
  ).toMatchObject({ prompt: "dusk\n\nscene", referenceImages: [base.media.url] });
});
