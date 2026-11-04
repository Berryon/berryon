import assert from "node:assert/strict";
import test, { after, afterEach, beforeEach } from "node:test";
import { installDomTestGlobals } from "@/lib/dom-test-setup";

// installDomTestGlobals must run before React/testing-library touch the DOM.
const dom = installDomTestGlobals();
const React = await import("react");
const { cleanup, render, screen } = await import("@testing-library/react");
const { NodeFlowTemplateTypePreview, formatNodeFlowTemplateTypeSummary } = await import(
  "./template-type-preview"
);

const labels = { image: "Image", video: "Video", text: "Text", audio: "Audio" };

beforeEach(() => cleanup());
afterEach(() => cleanup());
after(() => dom.restore());

test("template type preview renders ordered chips with a full aria label", () => {
  const counts = { image: 1, video: 0, text: 1, audio: 0 };
  render(
    React.createElement(NodeFlowTemplateTypePreview, {
      counts,
      labels,
      ariaLabel: formatNodeFlowTemplateTypeSummary(counts, labels),
    }),
  );
  const preview = screen.getByRole("img", { name: "Image ×1 · Text ×1" });
  const chips = Array.from(preview.children).map((chip) => ({
    title: chip.getAttribute("title"),
    text: chip.textContent,
    hasIcon: chip.querySelector("svg") !== null,
  }));
  assert.deepEqual(chips, [
    { title: "Image", text: "1", hasIcon: true },
    { title: "Text", text: "1", hasIcon: true },
  ]);
});

test("template type preview hides empty counts and empty input renders nothing", () => {
  const { container: empty } = render(
    React.createElement(NodeFlowTemplateTypePreview, {
      counts: { image: 0, video: 0, text: 0, audio: 0 },
      labels,
      ariaLabel: "",
    }),
  );
  assert.equal(empty.querySelector('[role="img"]'), null);

  const { container } = render(
    React.createElement(NodeFlowTemplateTypePreview, {
      counts: { image: 0, video: 2, text: 0, audio: 0 },
      labels,
      ariaLabel: "Video ×2",
    }),
  );
  assert.equal(screen.getByRole("img", { name: "Video ×2" }).children.length, 1);
  assert.equal(container.querySelectorAll("span").length > 0, true);
});

test("template type preview summary keeps the canonical type order", () => {
  assert.equal(
    formatNodeFlowTemplateTypeSummary({ image: 2, video: 1, text: 3, audio: 1 }, labels),
    "Image ×2 · Video ×1 · Text ×3 · Audio ×1",
  );
});
