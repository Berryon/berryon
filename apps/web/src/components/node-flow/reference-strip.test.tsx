import assert from "node:assert/strict";
import test, { after, afterEach, beforeEach } from "node:test";
import { installDomTestGlobals } from "@/lib/dom-test-setup";
import type { NodeFlowReference } from "@/lib/node-flow-references";

const dom = installDomTestGlobals();
const React = await import("react");
const { cleanup, fireEvent, render, screen } = await import("@testing-library/react");
const { I18nextProvider } = await import("react-i18next");
const i18next = await import("i18next");
const { nodeFlow: nodeFlowEn } = await import("@/locales/en/node-flow");
const { NodeFlowReferenceStrip } = await import("./reference-strip");

const i18n = i18next.createInstance();
await i18n.init({
  lng: "en",
  fallbackLng: "en",
  defaultNS: "nodeFlow",
  resources: { en: { nodeFlow: nodeFlowEn } },
});

function reference(
  edgeId: string,
  type: "image" | "video",
  number: number,
  title: string,
): NodeFlowReference {
  return {
    edgeId,
    nodeId: `node-${edgeId}`,
    type,
    title,
    media:
      type === "image" ? { id: `m-${edgeId}`, url: `https://img.berryon.art/${edgeId}.png` } : null,
    number,
  };
}

const added: number[] = [];
const removed: string[] = [];

function renderStrip(overrides: Record<string, unknown> = {}) {
  return render(
    React.createElement(
      I18nextProvider,
      { i18n },
      React.createElement(NodeFlowReferenceStrip, {
        references: [reference("e1", "image", 1, "Hero"), reference("e2", "video", 2, "Clip")],
        disabled: false,
        onAdd: () => added.push(1),
        onRemove: (edgeId: string) => removed.push(edgeId),
        onReorder: () => {},
        ...overrides,
      } as never),
    ),
  );
}

beforeEach(() => {
  added.length = 0;
  removed.length = 0;
  cleanup();
});
afterEach(() => cleanup());
after(() => dom.restore());

test("reference strip labels the section and exposes the add action", () => {
  renderStrip();
  assert.equal(screen.getByRole("region").getAttribute("aria-label"), "Connected references");
  fireEvent.click(screen.getByRole("button", { name: "Connected references" }));
  assert.deepEqual(added, [1]);
});

test("image reference rows show the thumbnail and image count", () => {
  renderStrip();
  const image = screen.getByRole("button", { name: "Reorder reference image Hero" });
  assert.match(image.querySelector("img")?.getAttribute("src") ?? "", /e1\.png/);
  assert.equal(screen.getByText("1 reference images").textContent, "1 reference images");
});

test("removing a reference reports its edge id", () => {
  renderStrip();
  fireEvent.click(screen.getByRole("button", { name: "Remove reference image Hero" }));
  assert.deepEqual(removed, ["e1"]);
});

test("disabled strip disables add and remove actions", () => {
  renderStrip({ disabled: true });
  assert.equal(
    (screen.getByRole("button", { name: "Connected references" }) as HTMLButtonElement).disabled,
    true,
  );
  assert.equal(
    (screen.getByRole("button", { name: "Remove reference image Hero" }) as HTMLButtonElement)
      .disabled,
    true,
  );
});

test("video reference renders a non-sortable row without an image count", () => {
  renderStrip({ references: [reference("e2", "video", 2, "Clip")] });
  const item = window.document.querySelector(".nf-reference-strip-item");
  assert.ok(item);
  // The reorder activator exists for every row but is disabled for non-image references.
  const reorder = item.querySelector('button[aria-label^="Reorder"]') as HTMLButtonElement;
  assert.equal(reorder.disabled, true);
  assert.equal(item.querySelectorAll("img").length, 0);
  assert.equal(screen.queryByText(/reference images/), null);
});
