import assert from "node:assert/strict";
import test, { after, afterEach, beforeEach } from "node:test";
import { installDomTestGlobals } from "@/lib/dom-test-setup";

const dom = installDomTestGlobals();
const React = await import("react");
const { cleanup, fireEvent, render, screen } = await import("@testing-library/react");
const { NodeFlowMediaLoadError } = await import("./media-load-error");

const retries: number[] = [];

function renderError(overrides: Record<string, unknown> = {}) {
  render(
    React.createElement(NodeFlowMediaLoadError, {
      message: "Image failed to load",
      retryLabel: "Retry",
      onRetry: () => retries.push(1),
      ...overrides,
    }),
  );
}

beforeEach(() => {
  retries.length = 0;
  cleanup();
});
afterEach(() => cleanup());
after(() => dom.restore());

test("media load error exposes the alert message and retry action", () => {
  renderError();
  const alert = screen.getByRole("alert");
  assert.equal(alert.textContent?.includes("Image failed to load"), true);
  const button = screen.getByRole("button", { name: "Retry" });
  fireEvent.click(button);
  assert.equal(retries.length, 1);
});

test("media load error keeps an optional caller class alongside its own", () => {
  renderError({ className: "caller-class" });
  const alert = screen.getByRole("alert");
  assert.equal(alert.classList.contains("nf-media-load-error"), true);
  assert.equal(alert.classList.contains("caller-class"), true);
});
