import assert from "node:assert/strict";
import test, { after, afterEach, beforeEach } from "node:test";
import { installDomTestGlobals } from "@/lib/dom-test-setup";

const dom = installDomTestGlobals();
const React = await import("react");
const { cleanup, fireEvent, render, screen, waitFor } = await import("@testing-library/react");
const { I18nextProvider } = await import("react-i18next");
const i18next = await import("i18next");
const { nodeFlow: nodeFlowEn } = await import("@/locales/en/node-flow");
const { NodeFlowHelpMenu } = await import("./help-menu");

const i18n = i18next.createInstance();
await i18n.init({
  lng: "en",
  fallbackLng: "en",
  defaultNS: "nodeFlow",
  resources: { en: { nodeFlow: nodeFlowEn } },
});

let shortcuts = 0;
let portal: HTMLDivElement;

function renderMenu() {
  portal = document.createElement("div");
  portal.setAttribute("data-testid", "help-portal");
  document.body.append(portal);
  return render(
    React.createElement(
      I18nextProvider,
      { i18n },
      React.createElement(NodeFlowHelpMenu, {
        portalContainer: portal,
        onShortcuts: () => {
          shortcuts += 1;
        },
      }),
    ),
  );
}

function trigger() {
  return screen.getByRole("button", { name: nodeFlowEn.workbench.help });
}

beforeEach(() => {
  shortcuts = 0;
  cleanup();
  document.querySelector("[data-testid='help-portal']")?.remove();
});
afterEach(() => {
  cleanup();
  portal?.remove();
});
after(() => dom.restore());

test("renders a labelled help trigger without any menu content", () => {
  renderMenu();
  assert.ok(trigger());
  assert.equal(screen.queryByRole("menu"), null);
});

test("mouse hover opens the menu after the hover delay", async () => {
  renderMenu();
  fireEvent.pointerEnter(trigger(), { pointerType: "mouse" });
  await waitFor(() => assert.ok(screen.getByRole("menu")), { timeout: 2000 });
  assert.ok(screen.getByRole("menuitem", { name: nodeFlowEn.workbench.updates }));
  assert.ok(screen.getByRole("menuitem", { name: nodeFlowEn.workbench.tutorial }));
  assert.ok(screen.getByRole("menuitem", { name: nodeFlowEn.workbench.connectAgent }));
  assert.ok(screen.getByRole("menuitem", { name: nodeFlowEn.workbench.feedback }));
  assert.ok(screen.getByRole("menuitem", { name: nodeFlowEn.workbench.shortcuts }));
});

test("only the shortcuts row activates and non-shortcuts rows are aria-disabled", async () => {
  renderMenu();
  fireEvent.pointerEnter(trigger(), { pointerType: "mouse" });
  const shortcutsItem = await screen.findByRole("menuitem", {
    name: nodeFlowEn.workbench.shortcuts,
  });
  const updates = screen.getByRole("menuitem", { name: nodeFlowEn.workbench.updates });
  assert.equal(updates.getAttribute("aria-disabled"), "true");
  assert.equal(shortcutsItem.getAttribute("aria-disabled"), "false");
  fireEvent.click(updates);
  assert.equal(shortcuts, 0);
  fireEvent.click(shortcutsItem);
  assert.equal(shortcuts, 1);
});

test("touch pointer entry does not open the menu", async () => {
  renderMenu();
  fireEvent.pointerEnter(trigger(), { pointerType: "touch" });
  await new Promise((resolve) => setTimeout(resolve, 400));
  assert.equal(screen.queryByRole("menu"), null);
});
