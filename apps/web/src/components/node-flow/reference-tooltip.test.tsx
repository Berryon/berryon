import assert from "node:assert/strict";
import test, { after, afterEach, beforeEach } from "node:test";
import { installDomTestGlobals } from "@/lib/dom-test-setup";

const dom = installDomTestGlobals();
const React = await import("react");
const { cleanup, fireEvent, render, screen } = await import("@testing-library/react");
const { FlowTooltip } = await import("./reference-tooltip");

function renderTooltip(overrides: Record<string, unknown> = {}) {
  return render(
    React.createElement(
      FlowTooltip,
      {
        label: "Tooltip label",
        delayDuration: 0,
        ...overrides,
      } as never,
      React.createElement("button", { type: "button" }, "Hover me"),
    ) as never,
  );
}

beforeEach(() => cleanup());
afterEach(() => cleanup());
after(() => dom.restore());

test("renders the trigger without a tooltip before interaction", () => {
  renderTooltip();
  assert.ok(screen.getByRole("button", { name: "Hover me" }));
  assert.equal(screen.queryByRole("tooltip"), null);
});

test("focusing the trigger opens the labelled tooltip and blur closes it", async () => {
  renderTooltip();
  const trigger = screen.getByRole("button", { name: "Hover me" });
  fireEvent.focus(trigger);
  const tooltip = await screen.findByRole("tooltip");
  assert.equal(tooltip.textContent, "Tooltip label");
  fireEvent.blur(trigger);
  await screen.findByRole("button", { name: "Hover me" });
  assert.equal(screen.queryByRole("tooltip"), null);
});

test("content class and z-index are forwarded to the tooltip", async () => {
  renderTooltip({ contentClassName: "custom-tooltip", zIndex: 42 });
  fireEvent.focus(screen.getByRole("button", { name: "Hover me" }));
  const tooltip = await screen.findByRole("tooltip");
  assert.ok(tooltip.className.includes("custom-tooltip"));
  assert.equal((tooltip as HTMLElement).style.zIndex, "42");
});
