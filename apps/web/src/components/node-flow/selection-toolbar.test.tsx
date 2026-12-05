import assert from "node:assert/strict";
import test, { after, afterEach, beforeEach } from "node:test";
import { createNodeFlowDocument } from "@repo/shared";
import { installDomTestGlobals } from "@/lib/dom-test-setup";

const dom = installDomTestGlobals();
const React = await import("react");
const { cleanup, fireEvent, render, screen, waitFor } = await import("@testing-library/react");
const { ReactFlow } = await import("@xyflow/react");
const { I18nextProvider } = await import("react-i18next");
const i18next = await import("i18next");
const { nodeFlow: nodeFlowEn } = await import("@/locales/en/node-flow");
const { NodeFlowUIProvider } = await import("./context");
const { NodeFlowSelectionToolbar } = await import("./selection-toolbar");
const { NODE_FLOW_LAYOUT_DEFAULT_GAP } = await import("@/lib/node-flow-layout-types");

const i18n = i18next.createInstance();
await i18n.init({
  lng: "en",
  fallbackLng: "en",
  defaultNS: "nodeFlow",
  resources: { en: { nodeFlow: nodeFlowEn } },
});

const calls: unknown[] = [];
function makeDocument(locked = false) {
  const doc = createNodeFlowDocument();
  for (const id of ["a", "b", "c"]) {
    doc.nodes.push({
      id,
      type: "image",
      position: { x: 0, y: 0 },
      title: id,
      media: { id: `m${id}`, url: `https://media.berryon.ai/${id}.png` },
      origin: { runId: "r1" },
    } as never);
  }
  doc.runs = [
    {
      id: "r1",
      nodeId: "a",
      ...(locked && { status: "running" }),
      results: [
        { mediaId: "ma", url: "https://media.berryon.ai/a.png", mediaType: "image" },
        { mediaId: "mb", url: "https://media.berryon.ai/b.png", mediaType: "image" },
      ],
    },
  ] as never;
  return doc;
}

function renderToolbar(
  options: { ids?: string[]; overrides?: Record<string, unknown>; locked?: boolean } = {},
) {
  const ids = options.ids ?? ["a", "b"];
  const ui = {
    document: makeDocument(options.locked),
    disabled: false,
    onSaveNodes: (ids: string[]) => calls.push(`save:${ids.join(",")}`),
    onGroupSelection: (ids: string[]) => calls.push(`group:${ids.join(",")}`),
    onStackSelection: (ids: string[]) => calls.push(`stack:${ids.join(",")}`),
    onLayoutNodes: (ids: string[], mode: string, gap: number) => {
      calls.push(`layout:${ids.join(",")}:${mode}:${gap}`);
      return true;
    },
    ...options.overrides,
  };
  const nodes = ids.map((id, index) => ({
    id,
    position: { x: index * 100, y: 0 },
    data: {},
    selected: true,
  }));
  return render(
    React.createElement(
      NodeFlowUIProvider,
      { value: ui as never },
      React.createElement(
        I18nextProvider,
        { i18n },
        React.createElement(
          ReactFlow,
          { nodes, edges: [], fitView: false },
          React.createElement(NodeFlowSelectionToolbar, {
            ids,
          } as never),
        ),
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

test("renders the selection actions", () => {
  renderToolbar();
  const toolbar = document.querySelector(".nf-selection-toolbar") as HTMLElement;
  assert.ok(toolbar);
  for (const label of ["layout", "save", "group", "stack", "download"] as const) {
    assert.ok(screen.getByRole("button", { name: nodeFlowEn.selection[label] }));
  }
  // Unimplemented actions are not rendered at all.
  assert.equal(screen.queryByRole("button", { name: nodeFlowEn.selection.subject }), null);
  assert.equal(screen.queryByRole("button", { name: nodeFlowEn.selection.feedback }), null);
});

test("save and group and stack forward the selected ids", () => {
  renderToolbar();
  fireEvent.click(screen.getByRole("button", { name: nodeFlowEn.selection.save }));
  fireEvent.click(screen.getByRole("button", { name: nodeFlowEn.selection.group }));
  fireEvent.click(screen.getByRole("button", { name: nodeFlowEn.selection.stack }));
  assert.deepEqual(calls, ["save:a,b", "group:a,b", "stack:a,b"]);
});

test("a single selection disables group and stack", () => {
  renderToolbar({ ids: ["a"] });
  assert.equal(
    screen.getByRole("button", { name: nodeFlowEn.selection.group }).getAttribute("aria-disabled"),
    "true",
  );
  assert.equal(
    screen.getByRole("button", { name: nodeFlowEn.selection.stack }).getAttribute("aria-disabled"),
    "true",
  );
  // Saving/downloading the single generated node stays available.
  assert.equal(
    screen.getByRole("button", { name: nodeFlowEn.selection.save }).getAttribute("aria-disabled"),
    "false",
  );
  assert.equal(
    screen
      .getByRole("button", { name: nodeFlowEn.selection.download })
      .getAttribute("aria-disabled"),
    "false",
  );
});

test("disabled mode disables save and selection actions", () => {
  renderToolbar({ overrides: { disabled: true } });
  for (const label of ["save", "group", "stack"] as const) {
    assert.equal(
      screen
        .getByRole("button", { name: nodeFlowEn.selection[label] })
        .getAttribute("aria-disabled"),
      "true",
    );
  }
});

test("the layout menu applies a row layout", async () => {
  renderToolbar();
  const trigger = screen.getByRole("button", { name: nodeFlowEn.selection.layout });
  fireEvent.pointerDown(trigger);
  fireEvent.click(trigger);
  const row = await waitFor(() =>
    screen.getByRole("menuitemradio", { name: nodeFlowEn.selection.layoutRow }),
  );
  // The unlocked selection keeps the old menu: no locked-node hint is rendered.
  assert.equal(document.querySelector("[data-selection-layout-locked-hint]"), null);
  fireEvent.click(row);
  await waitFor(() => assert.ok(calls.length > 0));
  assert.equal(calls[0], `layout:a,b:row:${NODE_FLOW_LAYOUT_DEFAULT_GAP}`);
});

test("locked nodes count against the layout threshold", () => {
  renderToolbar({ ids: ["a", "b"], locked: true });
  const trigger = screen.getByRole("button", { name: nodeFlowEn.selection.layout });
  assert.equal(trigger.getAttribute("aria-disabled"), "true");
  fireEvent.pointerDown(trigger);
  fireEvent.click(trigger);
  assert.equal(document.querySelector('[role="menu"]'), null);
  assert.equal(document.querySelector("[data-selection-layout-locked-hint]"), null);
  assert.deepEqual(calls, []);
});

test("two unlocked nodes keep layout available and show how many stay fixed", async () => {
  renderToolbar({ ids: ["a", "b", "c"], locked: true });
  const trigger = screen.getByRole("button", { name: nodeFlowEn.selection.layout });
  assert.equal(trigger.getAttribute("aria-disabled"), "false");
  fireEvent.pointerDown(trigger);
  fireEvent.click(trigger);
  const hint = await screen.findByText(String(i18n.t("selection.layoutLockedHint", { count: 1 })));
  assert.equal(hint.textContent, "1 locked node stays fixed");
  assert.equal(hint.getAttribute("data-selection-layout-locked-hint"), "true");
  const row = await waitFor(() =>
    screen.getByRole("menuitemradio", { name: nodeFlowEn.selection.layoutRow }),
  );
  fireEvent.click(row);
  await waitFor(() => assert.ok(calls.length > 0));
  // The locked id stays in the forwarded selection; the editor drops it from the layout itself.
  assert.equal(calls[0], `layout:a,b,c:row:${NODE_FLOW_LAYOUT_DEFAULT_GAP}`);
});

test("the layout menu is disabled for a single node", () => {
  renderToolbar({ ids: ["a"] });
  assert.equal(
    screen.getByRole("button", { name: nodeFlowEn.selection.layout }).getAttribute("aria-disabled"),
    "true",
  );
});

test("the download button is enabled for generated media", () => {
  renderToolbar();
  const download = screen.getByRole("button", { name: nodeFlowEn.selection.download });
  assert.equal(download.getAttribute("aria-disabled"), "false");
});
