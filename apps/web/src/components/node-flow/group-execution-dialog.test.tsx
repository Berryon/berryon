import assert from "node:assert/strict";
import test, { after, afterEach, beforeEach } from "node:test";
import {
  createNodeFlowDocument,
  type NodeFlowDocument,
  type NodeFlowGroup,
  type NodeFlowNode,
  type NodeFlowRunRecord,
} from "@repo/shared";
import { installDomTestGlobals } from "@/lib/dom-test-setup";
import { createNodeFlowNode, createNodeFlowRun } from "@/lib/node-flow";

const dom = installDomTestGlobals();
const React = await import("react");
const { cleanup, fireEvent, render, screen } = await import("@testing-library/react");
const { I18nextProvider } = await import("react-i18next");
const i18next = await import("i18next");
const { nodeFlow: nodeFlowEn } = await import("@/locales/en/node-flow");
const { NodeFlowGroupExecutionDialog } = await import("./group-execution-dialog");

const i18n = i18next.createInstance();
await i18n.init({
  lng: "en",
  fallbackLng: "en",
  defaultNS: "nodeFlow",
  resources: { en: { nodeFlow: nodeFlowEn } },
});

const PROJECT_ID = "11111111-1111-4111-8111-111111111111";

function imageNode(id: string, prompt = `Prompt ${id}`): NodeFlowNode {
  return createNodeFlowNode("image", { x: 0, y: 0 }, { id, title: `Node ${id}`, prompt });
}

function textNode(id: string, prompt = ""): NodeFlowNode {
  return createNodeFlowNode(
    "text",
    { x: 0, y: 0 },
    {
      id,
      title: `Node ${id}`,
      text: prompt,
      prompt,
    },
  );
}

function group(id: string, nodeIds: string[]): NodeFlowGroup {
  return { id, title: `Group ${id}`, nodeIds, color: "blue" };
}

function makeDocument(nodes: NodeFlowNode[], runs: NodeFlowRunRecord[] = []): NodeFlowDocument {
  const document = createNodeFlowDocument();
  document.nodes.push(...nodes);
  document.groups = [
    group(
      "g1",
      nodes.map((node) => node.id),
    ),
  ];
  document.runs.push(...runs);
  return document;
}

function makeRun(nodeId: string, status: NodeFlowRunRecord["status"]): NodeFlowRunRecord {
  const owner = createNodeFlowDocument();
  owner.nodes.push(imageNode("owner"));
  const base = createNodeFlowRun(owner, "owner", PROJECT_ID);
  return { ...base, id: crypto.randomUUID(), nodeId, status };
}

const calls = { confirm: 0, retry: 0, cancel: 0, open: 0 };

function renderDialog(overrides: Record<string, unknown> = {}) {
  return render(
    React.createElement(
      I18nextProvider,
      { i18n },
      React.createElement(NodeFlowGroupExecutionDialog, {
        open: true,
        onOpenChange: () => {
          calls.open += 1;
        },
        groupId: "g1",
        document: makeDocument([imageNode("a"), imageNode("b")]),
        onConfirm: () => {
          calls.confirm += 1;
        },
        onRetry: () => {
          calls.retry += 1;
        },
        onCancel: () => {
          calls.cancel += 1;
        },
        ...overrides,
      } as never),
    ),
  );
}

beforeEach(() => {
  calls.confirm = 0;
  calls.retry = 0;
  calls.cancel = 0;
  calls.open = 0;
  cleanup();
});
afterEach(() => cleanup());
after(() => dom.restore());

test("valid group shows the ordered steps and confirms through the callback", () => {
  let fetches = 0;
  const previousFetch = globalThis.fetch;
  globalThis.fetch = (async () => {
    fetches += 1;
    throw new Error("preflight dialog must not perform network requests");
  }) as typeof fetch;
  try {
    renderDialog();
    const dialog = screen.getByRole("dialog");
    assert.match(dialog.textContent ?? "", /Group g1/);
    const steps = [...window.document.querySelectorAll("ol li")].map(
      (item) => item.textContent ?? "",
    );
    assert.equal(steps.length, 2);
    assert.match(steps[0], /Step 1/);
    assert.match(steps[0], /Node a/);
    assert.match(steps[1], /Step 2/);
    assert.match(steps[1], /Node b/);
    const confirm = screen.getByRole("button", { name: nodeFlowEn.groupExecution.confirm });
    assert.equal((confirm as HTMLButtonElement).disabled, false);
    fireEvent.click(confirm);
    assert.equal(calls.confirm, 1);
    assert.equal(fetches, 0);
  } finally {
    globalThis.fetch = previousFetch;
  }
});

test("blocked groups list localized reasons and disable confirmation", () => {
  renderDialog({
    document: makeDocument([imageNode("a"), textNode("b", "")]),
  });
  const alert = screen.getByRole("alert");
  assert.ok(alert.textContent?.includes(nodeFlowEn.groupExecution.blocked));
  assert.match(alert.textContent ?? "", /Only image and video nodes can run/);
  assert.equal(
    (screen.getByRole("button", { name: nodeFlowEn.groupExecution.confirm }) as HTMLButtonElement)
      .disabled,
    true,
  );
});

test("insufficient credits block the confirmation", () => {
  renderDialog({ availableCredits: 0 });
  const alert = screen.getByRole("alert");
  assert.match(alert.textContent ?? "", /credit/i);
  assert.equal(
    (screen.getByRole("button", { name: nodeFlowEn.groupExecution.confirm }) as HTMLButtonElement)
      .disabled,
    true,
  );
});

test("running phase hides the close button, blocks escape and shows stop", () => {
  renderDialog({
    execution: {
      phase: "running",
      activeNodeId: "a",
      failedNodeId: null,
      confirmedTotalCredits: 7,
    },
  });
  assert.equal(screen.queryByRole("button", { name: /close/i }), null);
  fireEvent.keyDown(screen.getByRole("dialog"), { key: "Escape" });
  assert.equal(calls.open, 0);
  fireEvent.click(screen.getByRole("button", { name: nodeFlowEn.groupExecution.stop }));
  assert.equal(calls.cancel, 1);
  assert.equal(
    (screen.getByRole("button", { name: nodeFlowEn.groupExecution.running }) as HTMLButtonElement)
      .disabled,
    true,
  );
});

test("failed phase offers a retry for the failed member", () => {
  renderDialog({
    document: makeDocument([imageNode("a"), imageNode("b")]),
    execution: { phase: "failed", activeNodeId: null, failedNodeId: "b", confirmedTotalCredits: 7 },
  });
  assert.ok(screen.getByText(nodeFlowEn.groupExecution.failed));
  fireEvent.click(screen.getByRole("button", { name: nodeFlowEn.groupExecution.retry }));
  assert.equal(calls.retry, 1);
});

test("succeeded members are marked and the resume hint is shown", () => {
  const document = makeDocument([imageNode("a"), imageNode("b")]);
  document.runs.push(makeRun("a", "succeeded"));
  renderDialog({ document });
  assert.ok(screen.getByText(nodeFlowEn.groupExecution.status.succeeded));
  assert.match(screen.getByText(/completed member/).textContent ?? "", /1 completed member/);
});
