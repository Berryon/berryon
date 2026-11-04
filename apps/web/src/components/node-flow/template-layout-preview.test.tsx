import assert from "node:assert/strict";
import test, { after, afterEach, beforeEach } from "node:test";
import { installDomTestGlobals } from "@/lib/dom-test-setup";

const dom = installDomTestGlobals();
const React = await import("react");
const { cleanup, render, screen } = await import("@testing-library/react");
const { NodeFlowTemplateLayoutPreview } = await import("./template-layout-preview");

beforeEach(() => cleanup());
afterEach(() => cleanup());
after(() => dom.restore());

const preview = {
  nodes: [
    { id: "a", x: 4, y: 4, width: 20, height: 20, type: "image" as const },
    { id: "b", x: 60, y: 4, width: 20, height: 20, type: "text" as const },
  ],
  edges: [{ id: "e", x1: 14, y1: 14, x2: 70, y2: 14 }],
};

test("template layout preview renders rects, edge and aria label", () => {
  render(
    React.createElement(NodeFlowTemplateLayoutPreview, {
      preview,
      label: "Product layout preview",
    }),
  );
  const svg = screen.getByRole("img", { name: "Product layout preview" });
  assert.equal(svg.getAttribute("viewBox"), "0 0 100 64");
  const rects = svg.querySelectorAll("rect");
  assert.equal(rects.length, 2);
  assert.deepEqual(
    Array.from(rects).map((rect) => ({
      x: rect.getAttribute("x"),
      y: rect.getAttribute("y"),
      width: rect.getAttribute("width"),
      fill: rect.getAttribute("fill"),
    })),
    [
      { x: "4", y: "4", width: "20", fill: "#8fb8ff" },
      { x: "60", y: "4", width: "20", fill: "#ffd08a" },
    ],
  );
  assert.equal(svg.querySelectorAll("line").length, 1);
});

test("template layout preview renders nothing for an empty payload", () => {
  const { container } = render(
    React.createElement(NodeFlowTemplateLayoutPreview, {
      preview: { nodes: [], edges: [] },
      label: "empty",
    }),
  );
  assert.equal(container.querySelector("svg"), null);
});
