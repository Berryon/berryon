import type { AgentContextInput } from "@repo/shared";
import { expect, it, vi } from "vitest";
import { projectQuestionCanvasContext } from "./question-canvas-context";

vi.mock("../../db", () => ({ db: {} }));

const oldUrl = "https://cdn.example.org/original.png";
const newUrl = "https://cdn.example.org/replacement.png";
const hint = (id: string, type = "image") => ({
  id,
  type,
  x: 0,
  y: 0,
  w: 10,
  h: 10,
  props: type === "image" ? { assetUrl: oldUrl } : { text: "Note" },
});
const client: AgentContextInput = {
  shapes: [hint("shape:old"), hint("shape:changed"), hint("shape:note", "text")],
  selectedShapeIds: ["shape:old", "shape:changed", "shape:note"],
  viewportBounds: { x: 0, y: 0, w: 200, h: 200 },
  assets: [{ id: "stale", url: oldUrl }],
};
const page = (id: string) => ({ id, typeName: "page", index: "a1" });
const shape = (
  id: string,
  type: string,
  props: Record<string, unknown>,
  parentId = "page:here",
) => ({ id, typeName: "shape", parentId, type, props, x: 0, y: 0 });

it("projects the saved page and its groups, preserving valid nonimage context and replacing stale client images", () => {
  const store = {
    "page:other": page("page:other"),
    "page:here": page("page:here"),
    "shape:group": shape("shape:group", "group", {}),
    "shape:changed": shape(
      "shape:changed",
      "image",
      { assetId: "asset:new", url: oldUrl, w: 14, h: 15 },
      "shape:group",
    ),
    "shape:added": shape("shape:added", "image", { assetUrl: newUrl }),
    "shape:note": shape("shape:note", "text", { text: "Note" }),
    "shape:away": shape("shape:away", "image", { url: newUrl }, "page:other"),
    "asset:new": {
      id: "asset:new",
      typeName: "asset",
      type: "image",
      props: { src: newUrl, name: "New" },
    },
  };
  const result = projectQuestionCanvasContext(
    { document: { store }, session: { currentPageId: "page:here" } },
    client,
  );
  expect(result.shapes.map((s) => s.id).sort()).toEqual([
    "shape:added",
    "shape:changed",
    "shape:note",
  ]);
  expect(result.shapes.find((s) => s.id === "shape:changed")).toMatchObject({
    props: { assetId: "asset:new", assetUrl: newUrl, name: "New" },
    w: 14,
    h: 15,
  });
  expect(result.shapes.find((s) => s.id === "shape:note")).toEqual(hint("shape:note", "text"));
  expect(result.selectedShapeIds).toEqual(["shape:note"]);
  expect(result.assets).toEqual([]);
});

it("does not turn a legacy video poster, missing asset or upload placeholder into an editable image", () => {
  const store = {
    "page:here": page("page:here"),
    "shape:video": {
      ...shape("shape:video", "image", { url: oldUrl }),
      meta: { mediaType: "video" },
    },
    "shape:missing": shape("shape:missing", "image", { assetId: "asset:missing", url: oldUrl }),
    "shape:draft": {
      ...shape("shape:draft", "image", { url: oldUrl }),
      meta: { source: "generating" },
    },
  };
  const result = projectQuestionCanvasContext({ document: { store } }, client);
  expect(result.shapes).toHaveLength(3);
  expect(result.shapes.every((s) => !s.props?.assetUrl)).toBe(true);
  expect(result.shapes[0]?.props?.mediaType).toBe("video");
  expect(projectQuestionCanvasContext([], client).shapes).toEqual([]);
});
