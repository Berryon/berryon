import assert from "node:assert/strict";
import test, { after, afterEach, beforeEach } from "node:test";
import { installDomTestGlobals } from "@/lib/dom-test-setup";

const dom = installDomTestGlobals();
const React = await import("react");
const { cleanup, fireEvent, render, screen } = await import("@testing-library/react");
const { NodeFlowImageModelMenu } = await import("./image-model-menu");

const changes: string[] = [];
const options = [
  {
    id: "seedream-5-lite",
    name: "Seedream 5.0 Lite",
    icon: "/assets/node-flow/source-seedream.svg",
    resolution: "2K",
    tag: { kind: "new" as const, label: "NEW" },
  },
  {
    id: "seedream-5-pro",
    name: "Seedream 5.0 Pro",
    icon: "/assets/node-flow/source-seedream.svg",
    descriptor: "Fine",
  },
  {
    id: "gpt-image-2",
    name: "GPT Image 2",
    icon: "/assets/node-flow/source-gpt.svg",
    unavailableReason: "This model is not connected to Berryon yet.",
  },
];

function renderMenu(overrides: Record<string, unknown> = {}) {
  return render(
    React.createElement(NodeFlowImageModelMenu, {
      selectedId: "seedream-5-lite",
      options,
      disabled: false,
      label: "Image model",
      onChange: (id: string) => changes.push(id),
      ...overrides,
    } as never),
  );
}

beforeEach(() => {
  changes.length = 0;
  cleanup();
});
afterEach(() => cleanup());
after(() => dom.restore());

test("model menu trigger shows the selected model and icon", () => {
  renderMenu();
  const trigger = screen.getByRole("button", { name: "Image model" });
  assert.match(trigger.textContent ?? "", /Seedream 5\.0 Lite/);
  assert.match(trigger.querySelector("img")?.getAttribute("src") ?? "", /seedream\.svg/);
});

test("disabled model menu disables the trigger", () => {
  renderMenu({ disabled: true });
  assert.equal(
    (screen.getByRole("button", { name: "Image model" }) as HTMLButtonElement).disabled,
    true,
  );
});

test("opening the menu lists options with tags, badges and selection state", () => {
  renderMenu();
  fireEvent.click(screen.getByRole("button", { name: "Image model" }));
  assert.ok(screen.getByRole("dialog", { name: "Image model" }));
  const selected = window.document.querySelector('[data-model-id="seedream-5-lite"]');
  assert.equal(selected?.getAttribute("aria-pressed"), "true");
  assert.match(selected?.textContent ?? "", /NEW/);
  assert.match(selected?.textContent ?? "", /2K/);
  const pro = window.document.querySelector('[data-model-id="seedream-5-pro"]');
  assert.equal(pro?.getAttribute("aria-pressed"), "false");
  assert.match(pro?.textContent ?? "", /Fine/);
});

test("selecting an available model reports it and closes the menu", () => {
  renderMenu();
  fireEvent.click(screen.getByRole("button", { name: "Image model" }));
  const pro = window.document.querySelector('[data-model-id="seedream-5-pro"]') as Element;
  fireEvent.click(pro);
  assert.deepEqual(changes, ["seedream-5-pro"]);
  assert.equal(window.document.querySelector('[data-model-id="seedream-5-pro"]'), null);
});

test("unavailable options are aria-disabled and do not report a change", () => {
  renderMenu();
  fireEvent.click(screen.getByRole("button", { name: "Image model" }));
  const gpt = window.document.querySelector('[data-model-id="gpt-image-2"]') as Element;
  assert.equal(gpt.getAttribute("aria-disabled"), "true");
  fireEvent.click(gpt);
  assert.deepEqual(changes, []);
  // An unavailable option must not close the menu either.
  assert.ok(screen.getByRole("dialog"));
});

test("escape closes the model menu without changing the model", () => {
  renderMenu();
  fireEvent.click(screen.getByRole("button", { name: "Image model" }));
  assert.ok(screen.getByRole("dialog"));
  fireEvent.keyDown(window.document.body, { key: "Escape" });
  assert.equal(screen.queryByRole("dialog"), null);
  assert.deepEqual(changes, []);
});
