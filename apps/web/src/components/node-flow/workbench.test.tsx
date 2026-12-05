import assert from "node:assert/strict";
import test, { after, afterEach, beforeEach } from "node:test";
import { installDomTestGlobals } from "@/lib/dom-test-setup";

const dom = installDomTestGlobals();
const React = await import("react");
const { cleanup, fireEvent, render, screen, waitFor, within } = await import(
  "@testing-library/react"
);
const { I18nextProvider } = await import("react-i18next");
const i18next = await import("i18next");
const { nodeFlow: nodeFlowEn } = await import("@/locales/en/node-flow");
const { createNodeFlowDocument } = await import("@repo/shared");
const { NodeFlowUIProvider } = await import("./context");
const { NodeFlowWorkbench } = await import("./workbench");

const i18n = i18next.createInstance();
await i18n.init({
  lng: "en",
  fallbackLng: "en",
  defaultNS: "nodeFlow",
  resources: { en: { nodeFlow: nodeFlowEn } },
});

const calls: string[] = [];
function props(overrides: Record<string, unknown> = {}) {
  return {
    title: "Campaign canvas",
    onTitleChange: () => true,
    titleSaveOutcome: null,
    onBack: () => calls.push("back"),
    onNew: () => calls.push("new"),
    projectId: "p1",
    projects: [
      { id: "p1", name: "Campaign canvas" },
      { id: "p2", name: "Other canvas" },
    ],
    onSwitch: (id: string) => calls.push(`switch:${id}`),
    onOpenAdd: (point: { x: number; y: number }) => calls.push(`add:${point.x},${point.y}`),
    onAddNode: (type: "image" | "video") => calls.push(`node:${type}`),
    onAddMenuMouseLeave: () => {},
    onUpload: () => calls.push("upload"),
    onOpenAssets: () => calls.push("assets"),
    onOpenSearch: () => calls.push("search"),
    onOpenHistory: () => calls.push("history"),
    onOpenTemplates: () => calls.push("templates"),
    credits: 12,
    snapToGrid: true,
    onToggleSnap: () => calls.push("snap"),
    showEdges: true,
    onToggleEdges: () => calls.push("edges"),
    showMinimap: false,
    onToggleMinimap: () => calls.push("minimap"),
    onFit: () => calls.push("fit"),
    onZoom: (zoom: number) => calls.push(`zoom:${zoom}`),
    zoom: 1,
    ...overrides,
  };
}

function renderWorkbench(overrides: Record<string, unknown> = {}) {
  return render(
    React.createElement(
      NodeFlowUIProvider,
      {
        value: {
          document: createNodeFlowDocument(),
          disabled: false,
          onUpdateNode: () => true,
          onUncommittedDraftChange: () => {},
        } as never,
      },
      React.createElement(
        I18nextProvider,
        { i18n },
        React.createElement(NodeFlowWorkbench, props(overrides) as never),
      ),
    ),
  );
}

beforeEach(() => {
  calls.length = 0;
  cleanup();
});
afterEach(() => cleanup());
after(() => dom.restore());

test("renders the title and credits without placeholder chrome", () => {
  renderWorkbench();
  assert.ok(screen.getByText("Campaign canvas"));
  assert.ok(screen.getByText("12"));
  assert.equal(screen.queryByRole("button", { name: nodeFlowEn.workbench.account }), null);
  assert.equal(screen.queryByRole("button", { name: nodeFlowEn.workbench.agent }), null);
});

test("the brand button returns to projects", () => {
  renderWorkbench();
  fireEvent.click(screen.getByRole("button", { name: nodeFlowEn.backToProjects }));
  assert.deepEqual(calls, ["back"]);
});

test("the add button opens the menu at its rect", () => {
  renderWorkbench({ addMenuOpen: true });
  const add = screen.getByRole("button", { name: nodeFlowEn.addNode });
  assert.equal(add.getAttribute("aria-expanded"), "true");
  add.getBoundingClientRect = () =>
    ({
      left: 100,
      top: 200,
      right: 300,
      bottom: 240,
      width: 200,
      height: 40,
      x: 100,
      y: 200,
      toJSON: () => ({}),
    }) as DOMRect;
  fireEvent.click(add, { detail: 0 });
  // onOpenAdd receives the button's right edge plus 14 and its top.
  assert.deepEqual(calls, ["add:314,200"]);
});

test("rail buttons call their actions and reflect open state", () => {
  renderWorkbench({ searchOpen: true, templatesOpen: true });
  const search = screen.getByRole("button", { name: nodeFlowEn.workbench.search });
  assert.equal(search.getAttribute("aria-pressed"), "true");
  assert.equal(
    screen
      .getByRole("button", { name: nodeFlowEn.workbench.templates })
      .getAttribute("aria-pressed"),
    "true",
  );
  fireEvent.click(search);
  fireEvent.click(screen.getByRole("button", { name: nodeFlowEn.workbench.assets }));
  fireEvent.click(screen.getByRole("button", { name: nodeFlowEn.workbench.history }));
  fireEvent.click(screen.getByRole("button", { name: nodeFlowEn.workbench.templates }));
  assert.deepEqual(calls, ["search", "assets", "history", "templates"]);
});

test("viewport controls call their actions and expose pressed state", () => {
  renderWorkbench();
  fireEvent.click(screen.getByRole("button", { name: nodeFlowEn.workbench.minimap }));
  fireEvent.click(screen.getByRole("button", { name: nodeFlowEn.workbench.hideEdges }));
  fireEvent.click(screen.getByRole("button", { name: nodeFlowEn.workbench.snap }));
  fireEvent.click(screen.getByRole("button", { name: nodeFlowEn.workbench.fit }));
  assert.deepEqual(calls, ["minimap", "edges", "snap", "fit"]);
  assert.equal(
    screen.getByRole("button", { name: nodeFlowEn.workbench.snap }).getAttribute("aria-pressed"),
    "true",
  );
});

test("the zoom slider reports a numeric zoom", () => {
  renderWorkbench();
  fireEvent.change(screen.getByRole("slider", { name: nodeFlowEn.workbench.zoom }), {
    target: { value: "1.2" },
  });
  assert.deepEqual(calls, ["zoom:1.2"]);
});

test("the project switcher filters and switches canvases", async () => {
  renderWorkbench();
  fireEvent.click(screen.getByRole("button", { name: nodeFlowEn.workbench.switchCanvas }));
  const search = await waitFor(() =>
    screen.getByRole("textbox", { name: nodeFlowEn.workbench.searchCanvas }),
  );
  fireEvent.change(search, { target: { value: "Other" } });
  fireEvent.click(screen.getByRole("button", { name: /Other canvas/ }));
  assert.deepEqual(calls, ["switch:p2"]);
});

test("empty canvases show the double-click hint and offer direct creation and templates", () => {
  const { container } = renderWorkbench({ empty: true });
  const empty = container.querySelector<HTMLElement>(".nf-workbench-empty");
  assert.ok(empty);
  const actions = within(empty);
  assert.ok(actions.getByText(nodeFlowEn.workbench.doubleclick));
  assert.equal(actions.getAllByRole("button").length, 3);
  fireEvent.click(actions.getByRole("button", { name: nodeFlowEn.addImage }));
  fireEvent.click(actions.getByRole("button", { name: nodeFlowEn.addVideo }));
  fireEvent.click(actions.getByRole("button", { name: nodeFlowEn.workbench.templates }));
  assert.deepEqual(calls, ["node:image", "node:video", "templates"]);
});

test("a locked empty canvas disables its creation and template buttons", () => {
  const { container } = renderWorkbench({ empty: true, disabled: true });
  const empty = container.querySelector<HTMLElement>(".nf-workbench-empty");
  assert.ok(empty);
  for (const action of within(empty).getAllByRole<HTMLButtonElement>("button")) {
    assert.equal(action.disabled, true);
    fireEvent.click(action);
  }
  assert.deepEqual(calls, []);
});

test("Flow Agent toggle button appears when wired and reports open state", () => {
  renderWorkbench({
    onOpenFlowAgent: () => calls.push("flow-agent"),
    flowAgentOpen: true,
  });
  const button = screen.getByRole("button", { name: nodeFlowEn.workbench.flowAgent });
  assert.equal(button.getAttribute("aria-pressed"), "true");
  fireEvent.click(button);
  assert.deepEqual(calls, ["flow-agent"]);
});
