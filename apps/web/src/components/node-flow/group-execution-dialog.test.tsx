import assert from "node:assert/strict";
import test, { after, afterEach } from "node:test";
import { createNodeFlowDocument, type NodeFlowDocument } from "@repo/shared";
import { installDesktopAccount, signedInAccount } from "@/lib/desktop-account-test-harness";
import { installDomTestGlobals } from "@/lib/dom-test-setup";

const dom = installDomTestGlobals();
const React = await import("react");
const { cleanup, fireEvent, render } = await import("@testing-library/react");
const { I18nextProvider } = await import("react-i18next");
const i18next = await import("i18next");
const { nodeFlow: nodeFlowEn } = await import("@/locales/en/node-flow");
const { createNodeFlowNode, createNodeFlowRun } = await import("@/lib/node-flow");
const { planNodeFlowGroupExecution } = await import("@/lib/node-flow-group-execution");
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

function withRun(
  document: NodeFlowDocument,
  nodeId: string,
  status: "failed" | "unknown" | "succeeded" = "failed",
): NodeFlowDocument {
  const owner = createNodeFlowDocument();
  owner.nodes.push(
    createNodeFlowNode("image", { x: 0, y: 0 }, { id: "owner", title: "Owner", prompt: "p" }),
  );
  const base = createNodeFlowRun(owner, "owner", PROJECT_ID);
  return {
    ...document,
    runs: [
      ...document.runs,
      {
        ...base,
        id: `run-${nodeId}`,
        nodeId,
        status,
        results:
          status === "succeeded"
            ? [{ assetId: `asset-${nodeId}`, url: `https://cdn.example/${nodeId}.png` }]
            : [],
      } as never,
    ],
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
    document: withRun(fixture(), "b"),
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

test("a server rerun shows its own progress instead of the previous failure", () => {
  const phases = { a: "admitted", b: "prepared", c: "waiting" };
  const { view } = mount({
    document: ["a", "b", "c"].reduce((doc, id) => withRun(doc, id), fixture()),
    execution: { ...RUNNING, activeNodeIds: [] },
    serverRun: {
      status: "active",
      steps: Object.entries(phases).map(([nodeId, phase]) => ({ nodeId, phase })),
    },
  });
  assert.equal(view.queryByText("Failed"), null);
  assert.equal(view.getAllByText("Queued").length, 2);
});

test("an idle dialog still closes through Cancel", () => {
  const { calls, view } = mount({ execution: undefined });
  fireEvent.click(view.getByRole("button", { name: "Cancel" }));
  assert.deepEqual(calls, ["open:false"]);
});

const IDLE_VIEW = { ...RUNNING, phase: "idle" as const, activeNodeIds: [] as string[] };

test("an idle group with unknown submissions offers one-click recovery instead of a dead Run button", () => {
  const calls: string[] = [];
  const { view } = mount({
    billingEnabled: true,
    availableMicroUsd: 1_000_000,
    document: withRun(withRun(fixture(), "a", "unknown"), "b", "failed"),
    execution: IDLE_VIEW,
    onConfirm: () => calls.push("confirm"),
    onRetry: () => calls.push("retry"),
  });
  assert.equal(view.queryByRole("button", { name: "Run group" }), null);
  fireEvent.click(view.getByRole("button", { name: "Recover and run" }));
  assert.deepEqual(calls, ["retry"]);
});

test("a failed run with a mixed failed + unknown step keeps the Retry button", () => {
  const { view } = mount({
    billingEnabled: true,
    availableMicroUsd: 1_000_000,
    document: withRun(withRun(fixture(), "a", "unknown"), "b", "failed"),
    execution: {
      ...IDLE_VIEW,
      phase: "failed" as const,
      failedNodeId: "a",
      failedNodeIds: ["a", "b"],
    },
    onRetry: () => undefined,
  });
  assert.ok(view.getByRole("button", { name: "Retry failed steps" }));
});

test("an idle group without unknown submissions keeps the plain Run button", () => {
  const { view } = mount({
    billingEnabled: true,
    availableMicroUsd: 1_000_000,
    document: withRun(fixture(), "b", "failed"),
    execution: IDLE_VIEW,
    onConfirm: () => undefined,
    onRetry: () => undefined,
  });
  assert.ok(view.getByRole("button", { name: "Run group" }));
  assert.equal(view.queryByRole("button", { name: "Recover and run" }), null);
});

test("falls back to remaining recoverable step when execution.failedNodeId was removed from the group", () => {
  const calls: string[] = [];
  const doc = withRun(fixture(), "b", "unknown");
  const { view } = mount({
    billingEnabled: true,
    availableMicroUsd: 1_000_000,
    document: doc,
    execution: {
      ...IDLE_VIEW,
      phase: "failed" as const,
      failedNodeId: "deleted-node",
      failedNodeIds: ["deleted-node", "b"],
    },
    onRetry: () => calls.push("retry"),
  });
  const retryButton = view.getByRole("button", { name: "Retry failed steps" }) as HTMLButtonElement;
  assert.equal(retryButton.disabled, false);
  fireEvent.click(retryButton);
  assert.deepEqual(calls, ["retry"]);
});

test("skips execution.failedNodeId during retry when that node subsequently succeeded manually", () => {
  const calls: string[] = [];
  let doc = fixture();
  // Mark node "a" and "c" as completed manually; only node "b" still needs recovery.
  doc.nodes[0].media = { id: "m-a", url: "https://cdn.example/a.png" };
  doc.nodes[2].media = { id: "m-c", url: "https://cdn.example/c.png" };
  doc = withRun(withRun(withRun(doc, "a", "succeeded"), "c", "succeeded"), "b", "unknown");
  const singleStepCost = planNodeFlowGroupExecution(doc, "g1")?.steps[1]?.microUsd;
  assert.ok(typeof singleStepCost === "number" && singleStepCost > 0);
  const { view } = mount({
    billingEnabled: true,
    availableMicroUsd: singleStepCost,
    document: doc,
    execution: {
      ...IDLE_VIEW,
      phase: "failed" as const,
      failedNodeId: "a",
      failedNodeIds: ["a", "b"],
    },
    onRetry: () => calls.push("retry"),
  });
  const retryButton = view.getByRole("button", { name: "Retry failed steps" }) as HTMLButtonElement;
  assert.equal(retryButton.disabled, false);
  fireEvent.click(retryButton);
  assert.deepEqual(calls, ["retry"]);
});

test("paused groups separate remaining costs from earlier charges and wait for confirmation", () => {
  const { view, calls } = mount({
    billingEnabled: true,
    execution: { ...IDLE_VIEW, phase: "changed", confirmedTotalMicroUsd: 1_000_000 },
    onConfirm: () => calls.push("approved"),
  });
  assert.match(
    view.getByRole("alert").textContent ?? "",
    /Remaining steps.*\$.*excludes earlier charges/,
  );
  assert.deepEqual(calls, []);
  fireEvent.click(view.getByRole("button", { name: "Run group" }));
  assert.deepEqual(calls, ["approved"]);
});

test("a refused cancellation is visible on the affected row", () => {
  const { view } = mount({
    execution: { ...IDLE_VIEW, phase: "stopped", cancelUnavailableNodeIds: ["b"] },
  });
  assert.match(view.getAllByRole("listitem")[1].textContent ?? "", /Node b.*Could not cancel/);
});

test("a requoted member displays its previous approval and new price instead of failed", () => {
  const document = withRun(fixture(), "a");
  const signature = planNodeFlowGroupExecution(document, "g1")!.steps[0].signature;
  const { view } = mount({
    document,
    billingEnabled: true,
    execution: {
      ...IDLE_VIEW,
      phase: "changed",
      requotes: new Map([["a", { signature, previousMicroUsd: 400_000, microUsd: 900_000 }]]),
    },
  });
  const row = view.getAllByRole("listitem")[0].textContent ?? "";
  assert.match(row, /Node a.*Price changed: \$0\.400 → \$0\.900/);
  assert.doesNotMatch(row, /failed/i);
});

test("self-host confirms output counts and duration without displaying prices", async (t) => {
  const { env } = await import("@/env");
  const previous = env.VITE_SELF_HOST_MODE;
  t.after(() => {
    env.VITE_SELF_HOST_MODE = previous;
  });
  env.VITE_SELF_HOST_MODE = true;
  const doc = fixture();
  doc.nodes[0].draft.count = 2;
  doc.nodes[1] = createNodeFlowNode(
    "video",
    { x: 0, y: 0 },
    {
      id: "b",
      prompt: "Move",
      video: {
        model: "happywan",
        mode: "text",
        resolution: "720p",
        duration: 5,
        aspectRatio: "16:9",
      },
    },
  );
  const { view } = mount({ document: doc, execution: IDLE_VIEW, onConfirm: () => {} });
  assert.ok(view.getByRole("button", { name: "Run group" }));
  assert.ok(view.getByText("Pending output · Images 3 · Videos 1 (5s total)"));
  assert.doesNotMatch(document.body.textContent ?? "", /\$|Estimated total|Cost estimate/);
});

test("a group the Cloud balance cannot cover offers a top-up", () => {
  const options = { billingEnabled: true, availableMicroUsd: 0, execution: IDLE_VIEW };
  assert.equal(
    mount(options).view.container.ownerDocument.querySelector("[data-add-api-key]"),
    null,
  );
  cleanup();
  const desktop = installDesktopAccount(signedInAccount);
  try {
    desktop.publish(signedInAccount);
    const button = mount(options).view.container.ownerDocument.querySelector("[data-add-api-key]");
    assert.equal(button?.getAttribute("data-add-api-key"), "topUp");
    fireEvent.click(button!);
    assert.deepEqual(desktop.calls, ["openTopUp"]);
  } finally {
    cleanup();
    desktop.remove();
  }
});
