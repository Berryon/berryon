import assert from "node:assert/strict";
import test, { after, afterEach } from "node:test";
import { createNodeFlowDocument, type NodeFlowDocument } from "@repo/shared";
import { installDomTestGlobals } from "@/lib/dom-test-setup";

const dom = installDomTestGlobals();
const React = await import("react");
const { cleanup, fireEvent, render } = await import("@testing-library/react");
const { I18nextProvider } = await import("react-i18next");
const i18next = await import("i18next");
const { nodeFlow: nodeFlowEn } = await import("@/locales/en/node-flow");
const { createNodeFlowNode, createNodeFlowRun } = await import("@/lib/node-flow");
const { NodeFlowGroupExecutionDialog } = await import("./group-execution-dialog");

const i18n = i18next.createInstance();
await i18n.init({
  lng: "en",
  fallbackLng: "en",
  defaultNS: "nodeFlow",
  resources: { en: { nodeFlow: nodeFlowEn } },
});

afterEach(() => cleanup());
after(() => dom.restore());

const PROJECT_ID = "11111111-1111-4111-8111-111111111111";

function fixture(): NodeFlowDocument {
  const document = createNodeFlowDocument();
  for (const id of ["a", "b", "c"]) {
    document.nodes.push(
      createNodeFlowNode("image", { x: 0, y: 0 }, { id, title: `Node ${id}`, prompt: "p" }),
    );
  }
  document.groups = [{ id: "g1", title: "Group", nodeIds: ["a", "b", "c"], color: "blue" }];
  return document;
}

function withFailedRun(document: NodeFlowDocument, nodeId: string): NodeFlowDocument {
  const owner = createNodeFlowDocument();
  owner.nodes.push(
    createNodeFlowNode("image", { x: 0, y: 0 }, { id: "owner", title: "Owner", prompt: "p" }),
  );
  const base = createNodeFlowRun(owner, "owner", PROJECT_ID);
  return {
    ...document,
    runs: [...document.runs, { ...base, id: `run-${nodeId}`, nodeId, status: "failed" } as never],
  };
}

const RUNNING = {
  phase: "running" as const,
  activeNodeIds: ["a"],
  failedNodeId: null,
  failedNodeIds: [] as string[],
  blockedNodeIds: [] as string[],
  completedCount: 0,
  totalCount: 3,
  confirmedTotalMicroUsd: 3_000,
};

function mount(props: Record<string, unknown>) {
  const calls: string[] = [];
  const view = render(
    React.createElement(
      I18nextProvider,
      { i18n },
      React.createElement(NodeFlowGroupExecutionDialog, {
        open: true,
        onOpenChange: (next: boolean) => calls.push(`open:${next}`),
        groupId: "g1",
        document: fixture(),
        billingEnabled: false,
        execution: RUNNING,
        onCancel: () => calls.push("cancel"),
        ...props,
      } as never),
    ),
  );
  return { calls, view };
}

test("a running group can be dismissed with Escape without being cancelled", () => {
  const { calls } = mount({});
  fireEvent.keyDown(window.document.activeElement ?? window.document.body, { key: "Escape" });
  assert.deepEqual(calls, ["open:false"]);
});

test("Run in background closes the dialog and never cancels the run", () => {
  const { calls, view } = mount({});
  fireEvent.click(view.getByRole("button", { name: "Run in background" }));
  assert.deepEqual(calls, ["open:false"]);
});

test("the close button stays available while running and does not cancel", () => {
  const { calls, view } = mount({});
  fireEvent.click(view.getByRole("button", { name: /close/i }));
  assert.deepEqual(calls, ["open:false"]);
});

test("Stop run is the only action that cancels", () => {
  const { calls, view } = mount({});
  fireEvent.click(view.getByRole("button", { name: "Stop run" }));
  assert.deepEqual(calls, ["cancel"]);
});

test("while running, only unstarted steps are queued; a failed step shows Failed", () => {
  const { view } = mount({
    document: withFailedRun(fixture(), "b"),
    execution: { ...RUNNING, failedNodeIds: ["b"] },
  });
  const text = (title: string) =>
    view.getAllByRole("listitem").find((row) => row.textContent?.includes(title))?.textContent ??
    "";
  assert.match(text("Node a"), /Running/);
  assert.match(text("Node b"), /Failed/);
  assert.doesNotMatch(text("Node b"), /Queued/);
  assert.match(text("Node c"), /Queued/);
});

test("an idle dialog still closes through Cancel", () => {
  const { calls, view } = mount({ execution: undefined });
  fireEvent.click(view.getByRole("button", { name: "Cancel" }));
  assert.deepEqual(calls, ["open:false"]);
});
