import { expect, it } from "vitest";
import { deriveImageRevisions, revisionMentions, uniqueLiveHead } from "./image-revisions";
import { buildMessages } from "./prompt-messages";

const canvas = {
  shapes: [{ id: "base", type: "image", x: 0, y: 0, w: 20, h: 20, props: { assetUrl: "a" } }],
  selectedShapeIds: [],
  viewportBounds: { x: 0, y: 0, w: 100, h: 100 },
};
const output = (url: string, round: number, width: number, editBaseUrl?: string) => ({
  id: url,
  url,
  round,
  width,
  height: 100,
  editBaseUrl,
  outputIndex: 0,
});
const versions = deriveImageRevisions(
  [
    output("a", 1, 100),
    { ...output("b", 3, 100), supersedes: ["base"] },
    output("c", 4, 160, "b"),
    output("d", 5, 100, "b"),
  ],
  canvas,
);
const choices = [...versions.entries()].map(([id, revision]) => ({ id, revision, live: true }));
it("uses conversation rounds and edit-base provenance and keeps the sibling head", () => {
  expect(versions.get("a")).toMatchObject({ alias: "R1 of square", head: false });
  expect(versions.get("b")).toMatchObject({ sourceRound: 1, head: false });
  expect(versions.get("c")).toMatchObject({ sourceRound: 3, head: true, format: "landscape" });
  expect(versions.get("d")).toMatchObject({ sourceRound: 3, head: true, format: "square" });
  expect(uniqueLiveHead(choices)).toBeUndefined();
  expect(uniqueLiveHead(choices.filter((item) => item.id !== "c"))?.id).toBe("d");
});
it("ignores off-canvas heads when identifying a unique live branch", () => {
  const live = choices.map((choice) => ({ ...choice, live: choice.id === "c" }));
  expect(uniqueLiveHead(live)?.id).toBe("c");
});
it("uses round mentions only for retrieving catalog entries, including archived drafts", () => {
  expect(revisionMentions("在第三版基础上，字体用回第一版")).toEqual([{ round: 3 }, { round: 1 }]);
  expect(revisionMentions("Adapt v1 with the lighting from R3")).toEqual([
    { round: 1 },
    { round: 3 },
  ]);
});
it("renders source round, branch head, format, and output index in model input", () => {
  const result = buildMessages([], "revise", canvas, {
    referenceCatalog: [
      {
        id: "c",
        url: "c",
        label: "Image",
        currentTurn: false,
        source: "generated_result",
        revision: versions.get("c"),
      },
    ],
  });
  const content = result[0].content;
  expect(
    Array.isArray(content) &&
      content.some(
        (b) =>
          b.type === "text" &&
          b.text.includes("R4 of landscape") &&
          b.text.includes('"live":false') &&
          b.text.includes('"sourceRound":3') &&
          b.text.includes('"head":true') &&
          b.text.includes('"outputIndex":0'),
      ),
  ).toBe(true);
});

it("keeps independent and uncertain legacy generations as separate heads", () => {
  const revisions = deriveImageRevisions(
    [
      output("a", 1, 100),
      { ...output("style-only", 2, 100), referenceImages: ["a"] },
      {
        ...output("ambiguous", 3, 100),
        referenceImages: ["a", "style-only"],
        supersedes: ["missing"],
      },
    ],
    canvas,
  );
  expect(
    [...revisions.values()].map(({ family, head, sourceRound }) => [family, head, sourceRound]),
  ).toEqual([
    ["a", true, undefined],
    ["style-only", true, undefined],
    ["ambiguous", true, undefined],
  ]);
  const olderEdit = deriveImageRevisions(
    [
      output("a", 1, 100),
      { ...output("b", 2, 100), referenceImages: ["a"], supersedes: ["removed-shape"] },
    ],
    canvas,
  );
  expect(olderEdit.get("a")?.head).toBe(false);
  expect(olderEdit.get("b")?.sourceRound).toBe(1);
});
