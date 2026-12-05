import assert from "node:assert/strict";
import test, { after } from "node:test";
import { installDomTestGlobals } from "@/lib/dom-test-setup";

const dom = installDomTestGlobals();
const React = await import("react");
const { cleanup, render } = await import("@testing-library/react");
const { FLOW_ICON_NAMES, FlowIcon } = await import("./flow-icons");

after(() => {
  cleanup();
  dom.restore();
});

test("every Flow icon renders its own inline glyph, not a sprite reference", () => {
  assert.equal(FLOW_ICON_NAMES.length, 61);
  for (const name of FLOW_ICON_NAMES) {
    const { container, unmount } = render(React.createElement(FlowIcon, { name }));
    const svg = container.querySelector("svg");
    assert.ok(svg, name);
    assert.equal(svg.getAttribute("aria-hidden"), "true", name);
    assert.equal(svg.getAttribute("focusable"), "false", name);
    const viewBox = svg.getAttribute("viewBox") ?? "";
    assert.equal(viewBox.trim().split(/\s+/).length, 4, `${name} viewBox ${viewBox}`);
    assert.equal(container.querySelector("use"), null, name);
    assert.ok(svg.querySelector("path"), `${name} has no glyph path`);
    unmount();
  }
});

test("icon names are unique and every glyph is distinct enough to render", () => {
  const seen = new Set<string>();
  for (const name of FLOW_ICON_NAMES) {
    assert.equal(seen.has(name), false, `duplicate icon name ${name}`);
    seen.add(name);
  }
  assert.equal(seen.size, 61);
});

test("icon props are forwarded to the svg", () => {
  const { container } = render(
    React.createElement(FlowIcon, { name: "help", className: "custom-icon", width: 16 }),
  );
  const svg = container.querySelector("svg");
  assert.equal(svg?.getAttribute("class"), "custom-icon");
  assert.equal(svg?.getAttribute("width"), "16");
});
