import { expect, it, vi } from "vitest";
import { withConversationRevisions } from "./conversation-image-revisions";
import { deriveImageRevisions, uniqueLiveHead } from "./image-revisions";
import { buildMessages } from "./prompt-messages";

vi.mock("../../db", () => ({ db: {} }));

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
it.each([
  "Go back to the opening draft",
  "Use the earliest artwork",
  "Borrow its texture for the current draft",
  "回到开头那张",
  "继续改最早那稿",
  "只借用最初的纹理",
])("exposes archived revision IDs independently of wording: %s", (message) => {
  const catalog = withConversationRevisions(
    [],
    [...versions].map(([url, revision]) => ({ id: url, url, revision })),
  );
  const text = JSON.stringify(buildMessages([], message, canvas, { referenceCatalog: catalog }));
  for (const { id, revision } of catalog) {
    expect(text).toContain(revision!.alias);
    expect(catalog.find((ref) => ref.id === id)?.revision).toEqual(versions.get(id));
  }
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

it("drops a deleted archived result on refresh and retains an independent attachment", () => {
  const [draft] = withConversationRevisions(
    [],
    [{ id: "archived", url: "a", revision: versions.get("a")! }],
  );
  const attachment = { ...draft, id: "upload", source: "attached" as const };
  expect(withConversationRevisions([draft, attachment], [])).toEqual([
    { ...attachment, revision: undefined },
  ]);
});
