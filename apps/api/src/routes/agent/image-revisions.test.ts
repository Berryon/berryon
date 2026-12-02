import { expect, it } from "vitest";
import {
  deriveImageRevisions,
  revisionMentions,
  revisionRoleGuidance,
  selectRevision,
} from "./image-revisions";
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
  for (const [message, id] of [
    ["change the type", "d"],
    ["回方稿", "d"],
    ["edit the banner", "c"],
    ["the first draft", "a"],
    ["刚才那版", "d"],
  ])
    expect(selectRevision(choices, message)?.id).toBe(id);
  expect(selectRevision(choices, "the portrait")).toBeUndefined();
});
it("requires clarification about independent or same-round alternatives", () => {
  const other = { ...choices[3], revision: { ...choices[3].revision, family: "unrelated" } };
  expect(selectRevision([...choices, other], "edit it")).toBeUndefined();
  expect(selectRevision([...choices, choices[3]], "edit it")).toBeUndefined();
});
it("recognizes a historical base and a position sample independently", () => {
  const message = "Take only the position from round 3, the rest from round 5";
  expect(revisionMentions(message)).toMatchObject([
    { round: 3, supporting: true },
    { round: 5, supporting: false },
  ]);
  expect(selectRevision(choices, message)?.id).toBe("d");
  expect(
    selectRevision(
      choices.map((c) => ({ ...c, live: false })),
      "use R3",
    )?.id,
  ).toBe("b");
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
          b.text.includes('"sourceRound":3') &&
          b.text.includes('"head":true') &&
          b.text.includes('"outputIndex":0'),
      ),
  ).toBe(true);
});

it("labels the resolved provider slots when applying a historic color", () => {
  expect(
    revisionRoleGuidance(
      "Use only the palette from R3",
      ["d", "b"],
      choices.map((c) => ({ url: c.id, revision: c.revision })),
      true,
    ),
  ).toContain("Image 1 is the edit base. Image 2: use only as the color reference.");
});

it("uses the portrait head for an additional output format and preserves it on the fork", () => {
  const branches = deriveImageRevisions(
    [output("one", 1, 75), output("two", 2, 75, "one")],
    canvas,
  );
  const live = [...branches].map(([url, revision]) => ({ url, revision, live: true }));
  expect(selectRevision(live, "还要一个方版，照这版另排")?.url).toBe("two");
  expect(selectRevision(live, "Make another square layout from this version")?.url).toBe("two");
  const tall = deriveImageRevisions([output("one", 1, 75), output("two", 2, 50, "one")], canvas);
  expect(tall.get("one")?.head).toBe(true);
});

it("disambiguates two outputs from the same round only with an explicit slot", () => {
  const one = { ...choices[0], revision: { ...choices[0].revision, head: true } };
  const two = { ...one, id: "two", revision: { ...one.revision, outputIndex: 1 } };
  expect(selectRevision([one, two], "Edit R1")).toBeUndefined();
  expect(selectRevision([one, two], "Edit R1 output 2")?.id).toBe("two");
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
it.each([
  ["Change R1’s color to blue", false, undefined],
  ["Remove the background from R1", false, undefined],
  ["把第一版的配色改成蓝色", false, undefined],
  ["Use only the color from R1", true, "color"],
  ["Only borrow R1’s palette", true, "color"],
  ["Use only the palette of R1 to create a new logo", true, "color"],
  ["Create a new logo using R1 only as a palette reference", true, "color"],
  ["杯子还是第二稿的位置好。只恢复当时的杯位，其他都按刚才提亮的竖稿。", true, "position"],
  ["只把底色恢复成第一张的浅灰，包和字按刚改的左包右字。", true, "color"],
])("grounds the local property role in %s", (message, supporting, property) => {
  expect(revisionMentions(String(message))[0]).toMatchObject({ supporting, property });
});

it("binds consecutive supporting properties separately from a trailing edit target", () => {
  const message = "Use only the color from R1 and the position from R3 to edit R5";
  expect(revisionMentions(message)).toEqual([
    { round: 1, supporting: true, property: "color" },
    { round: 3, supporting: true, property: "position" },
    { round: 5, supporting: false, property: undefined },
  ]);
  const catalog = choices.map((c) => ({ url: c.id, revision: c.revision }));
  expect(revisionRoleGuidance(message, ["d", "a", "b"], catalog, true)).toContain(
    "Image 1 is the edit base. Image 2: use only as the color reference. Image 3: use only as the position reference.",
  );
  expect(
    revisionRoleGuidance(
      "Create a new logo using the palette from R1",
      ["a"],
      catalog,
      false,
    ).trim(),
  ).toBe("Image 1: use only as the color reference.");
});

it("selects the source format and exact source aspect when reframing", () => {
  const inputs = [
    output("sq", 1, 100),
    output("wide", 2, 160, "sq"),
    output("wider", 3, 200, "wide"),
  ];
  const live = [...deriveImageRevisions(inputs, canvas)].map(([id, revision]) => ({
    id,
    revision,
    live: true,
  }));
  for (const message of [
    "Reframe the square as a portrait",
    "edit the 1:1 version",
    "把方图改成竖版",
  ]) {
    expect(selectRevision(live, message)?.id).toBe("sq");
  }
  expect(selectRevision(live, "Resize the 8:5 version to 1:1")?.id).toBe("wide");
  expect(selectRevision(live, "edit the 3:2 version")).toBeUndefined();
  expect(selectRevision(live, "reframe as a portrait")?.id).toBe("wider");
  expect(selectRevision(live, "edit the square and make it portrait")?.id).toBe("sq");
});
