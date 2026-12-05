import assert from "node:assert/strict";
import test, { after, afterEach, beforeEach } from "node:test";
import { createNodeFlowDocument } from "@repo/shared";
import { installDomTestGlobals } from "@/lib/dom-test-setup";

const dom = installDomTestGlobals();
const React = await import("react");
const { cleanup, fireEvent, render, screen } = await import("@testing-library/react");
const { ReactFlow } = await import("@xyflow/react");
const { I18nextProvider } = await import("react-i18next");
const i18next = await import("i18next");
const { nodeFlow: nodeFlowEn } = await import("@/locales/en/node-flow");
const { NodeFlowUIProvider } = await import("./context");
const { NodeFlowGroupFrames } = await import("./group-frames");

const i18n = i18next.createInstance();
await i18n.init({
  lng: "en",
  fallbackLng: "en",
  defaultNS: "nodeFlow",
  resources: { en: { nodeFlow: nodeFlowEn } },
});

const calls: unknown[] = [];
function makeDocument() {
  const doc = createNodeFlowDocument();
  for (const id of ["a", "b", "c"]) {
    doc.nodes.push({
      id,
      type: "image",
      position: { x: 0, y: 0 },
      title: id,
      media: { id: `m${id}`, url: `https://media.berryon.ai/${id}.png` },
    } as never);
  }
  doc.groups = [{ id: "g1", title: "My group", nodeIds: ["a", "b"] }] as never;
  return doc;
}
const rfNodes = [
  { id: "a", position: { x: 0, y: 0 }, data: {} },
  { id: "b", position: { x: 100, y: 0 }, data: {} },
  { id: "c", position: { x: 400, y: 0 }, data: {} },
];

function renderFrames(overrides: Record<string, unknown> = {}) {
  const ui = {
    document: makeDocument(),
    disabled: false,
    onSelectNodes: (ids: string[]) => calls.push(`select:${ids.join(",")}`),
    onOpenGroupExecution: (id: string) => calls.push(`run:${id}`),
    onRenameGroup: (id: string, title: string) => calls.push(`rename:${id}:${title}`),
    onRecolorGroup: (id: string, color: string) => calls.push(`color:${id}:${color}`),
    onSaveGroupTemplate: (id: string) => calls.push(`saveTemplate:${id}`),
    onUngroupGroup: (id: string) => calls.push(`ungroup:${id}`),
    onResizeGroup: (id: string, w: number, h: number) => calls.push(`resize:${id}:${w}:${h}`),
    onAddGroupMembers: (id: string) => calls.push(`addMembers:${id}`),
    onRemoveGroupMembers: (id: string) => calls.push(`removeMembers:${id}`),
    onSaveNodes: (ids: string[]) => calls.push(`save:${ids.join(",")}`),
    ...overrides,
  };
  return render(
    React.createElement(
      NodeFlowUIProvider,
      { value: ui as never },
      React.createElement(
        I18nextProvider,
        { i18n },
        React.createElement(
          ReactFlow,
          { nodes: rfNodes, edges: [], fitView: false },
          React.createElement(NodeFlowGroupFrames),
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

test("renders a group frame with its title and toolbar", () => {
  const { container } = renderFrames();
  const frame = container.querySelector(".nf-group-frame") as HTMLElement;
  assert.ok(frame);
  assert.equal(frame.getAttribute("aria-label"), "My group");
  assert.equal(frame.dataset.groupId, "g1");
  assert.ok(screen.getByText("My group"));
});

test("the run button opens the group execution dialog", () => {
  renderFrames();
  fireEvent.click(screen.getByRole("button", { name: nodeFlowEn.groupExecution.title }));
  assert.deepEqual(calls, ["run:g1"]);
});

test("renaming commits the new title on Enter", () => {
  renderFrames();
  fireEvent.click(screen.getByRole("button", { name: nodeFlowEn.selection.groupRename }));
  const input = screen.getByRole("textbox", {
    name: nodeFlowEn.selection.groupTitlePlaceholder,
  }) as HTMLInputElement;
  fireEvent.change(input, { target: { value: "Renamed group" } });
  for (const isComposing of [true, false]) {
    fireEvent.keyDown(input, { key: "Enter", isComposing, keyCode: 229 });
    assert.deepEqual(calls, []);
    assert.ok(input.isConnected);
  }
  fireEvent.keyDown(input, { key: "Enter" });
  assert.deepEqual(calls, ["rename:g1:Renamed group"]);
});

test("choosing a color recolors the group", () => {
  renderFrames();
  fireEvent.click(screen.getByRole("button", { name: nodeFlowEn.selection.groupColor }));
  const amber = screen.getByRole("button", { name: nodeFlowEn.selection.groupColorAmber });
  assert.equal(amber.getAttribute("aria-pressed"), "false");
  fireEvent.click(amber);
  assert.deepEqual(calls, ["color:g1:amber"]);
});

test("selecting members reports the member ids", () => {
  renderFrames();
  fireEvent.click(screen.getByRole("button", { name: nodeFlowEn.selection.groupSelectMembers }));
  assert.deepEqual(calls, ["select:a,b"]);
});

test("save-template and ungroup actions forward the group id", () => {
  renderFrames();
  fireEvent.click(screen.getByRole("button", { name: nodeFlowEn.selection.groupSaveTemplate }));
  fireEvent.click(screen.getByRole("button", { name: nodeFlowEn.selection.ungroup }));
  assert.deepEqual(calls, ["saveTemplate:g1", "ungroup:g1"]);
});

test("the resize handle supports keyboard resizing", () => {
  const { container } = renderFrames();
  const handle = container.querySelector(".nf-group-resize-handle") as Element;
  fireEvent.keyDown(handle, { key: "ArrowRight" });
  fireEvent.keyDown(handle, { key: "ArrowLeft" });
  fireEvent.keyDown(handle, { key: "ArrowDown", shiftKey: true });
  const [grow, shrink, shifted] = calls as string[];
  assert.equal(grow, "resize:g1:1.05:1");
  assert.equal(shrink, `resize:g1:${1 / 1.05}:1`);
  assert.equal(shifted, "resize:g1:1:1.15");
});

test("a disabled workbench disables the group actions", () => {
  renderFrames({ disabled: true });
  assert.equal(
    (screen.getByRole("button", { name: nodeFlowEn.groupExecution.title }) as HTMLButtonElement)
      .disabled,
    true,
  );
  assert.equal(
    (screen.getByRole("button", { name: nodeFlowEn.selection.ungroup }) as HTMLButtonElement)
      .disabled,
    true,
  );
});
