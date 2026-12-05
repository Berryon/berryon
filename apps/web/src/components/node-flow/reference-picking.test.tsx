import assert from "node:assert/strict";
import test, { after, afterEach, beforeEach } from "node:test";
import { installDomTestGlobals } from "@/lib/dom-test-setup";

const dom = installDomTestGlobals();
const React = await import("react");
const { cleanup, fireEvent, render, screen } = await import("@testing-library/react");
const { I18nextProvider } = await import("react-i18next");
const i18next = await import("i18next");
const { nodeFlow: nodeFlowEn } = await import("@/locales/en/node-flow");
const { NodeFlowReferencePickBanner, NodeFlowReferencePickHint, NodeFlowReferencePickTarget } =
  await import("./reference-picking");

const i18n = i18next.createInstance();
await i18n.init({
  lng: "en",
  fallbackLng: "en",
  defaultNS: "nodeFlow",
  resources: { en: { nodeFlow: nodeFlowEn } },
});

const calls: string[] = [];

function wrap(children: React.ReactNode) {
  return React.createElement(I18nextProvider, { i18n }, children);
}

beforeEach(() => {
  calls.length = 0;
  cleanup();
});
afterEach(() => cleanup());
after(() => dom.restore());

test("the pick banner portals into the body and exits on click", () => {
  render(
    wrap(React.createElement(NodeFlowReferencePickBanner, { onExit: () => calls.push("exit") })),
  );
  assert.equal(screen.getByRole("status").textContent, nodeFlowEn.p2.pickFromCanvas);
  const exit = screen.getByRole("button", { name: nodeFlowEn.p2.exitPick });
  const banner = exit.closest(".nf-reference-pick-banner");
  assert.ok(banner);
  // createPortal mounts the banner as a direct child of body, outside the render container.
  assert.equal(banner.parentElement, document.body);
  fireEvent.click(exit);
  assert.deepEqual(calls, ["exit"]);
});

test("the pick target shows the escape hint", () => {
  const { container } = render(wrap(React.createElement(NodeFlowReferencePickTarget)));
  // The target is not portalled; the escape hint stays inside the render container.
  assert.equal(container.querySelector("kbd")?.textContent, "ESC");
  assert.equal(document.body.querySelector(".nf-reference-pick-target")?.parentElement, container);
  assert.match(
    container.textContent ?? "",
    new RegExp(nodeFlowEn.p2.exitPick.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")),
  );
});

test("the pick hint is a positioned tooltip with the hovered title", () => {
  render(
    wrap(
      React.createElement(NodeFlowReferencePickHint, {
        title: "Image node",
        point: { x: 120, y: 80 },
      }),
    ),
  );
  const hint = screen.getByRole("tooltip");
  assert.match(hint.textContent ?? "", /Image node/);
  assert.match(hint.getAttribute("style") ?? "", /translate\(120px, 80px\)/);
  assert.equal(hint.parentElement, document.body);
});

test("unmounting removes the portalled banner", () => {
  const view = render(
    wrap(React.createElement(NodeFlowReferencePickBanner, { onExit: () => calls.push("exit") })),
  );
  assert.ok(document.querySelector(".nf-reference-pick-banner"));
  view.unmount();
  assert.equal(document.querySelector(".nf-reference-pick-banner"), null);
});
