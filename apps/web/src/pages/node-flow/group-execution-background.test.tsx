import assert from "node:assert/strict";
import test, { after, afterEach } from "node:test";
import { createNodeFlowDocument, type NodeFlowDocument } from "@repo/shared";
import { installDomTestGlobals } from "@/lib/dom-test-setup";
import { createNodeFlowNode, createNodeFlowRun } from "@/lib/node-flow";

const dom = installDomTestGlobals();
const React = await import("react");
const { act, cleanup, fireEvent, render } = await import("@testing-library/react");
const { QueryClient, QueryClientProvider } = await import("@tanstack/react-query");
const { I18nextProvider } = await import("react-i18next");
const i18next = await import("i18next");
const { nodeFlow: nodeFlowEn } = await import("@/locales/en/node-flow");
const { NodeFlowGroupExecutionDialog } = await import(
  "@/components/node-flow/group-execution-dialog"
);
const { NodeFlowGroupRunningBadge } = await import("@/components/node-flow/group-running-badge");
const { useNodeFlowGroupExecution } = await import("./use-node-flow-group-execution");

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

/** Two groups of two independent members each; every submission waits for an explicit release. */
function makeWorld() {
  const document: NodeFlowDocument = createNodeFlowDocument();
  for (const id of ["a1", "a2", "b1", "b2"]) {
    document.nodes.push(
      createNodeFlowNode("image", { x: 0, y: 0 }, { id, title: `Node ${id}`, prompt: "p" }),
    );
  }
  document.groups = [
    { id: "ga", title: "Group A", nodeIds: ["a1", "a2"], color: "blue" },
    { id: "gb", title: "Group B", nodeIds: ["b1", "b2"], color: "green" },
  ];
  const owner = createNodeFlowDocument();
  owner.nodes.push(
    createNodeFlowNode("image", { x: 0, y: 0 }, { id: "o", title: "O", prompt: "p" }),
  );
  const base = createNodeFlowRun(owner, "o", PROJECT_ID);
  const gates = new Map<string, () => void>();
  const submitted: string[] = [];
  let counter = 0;
  const flow = {
    document,
    readDocument: () => document,
    run: async (nodeId: string) => {
      submitted.push(nodeId);
      await new Promise<void>((resolve) => gates.set(nodeId, resolve));
      const node = document.nodes.find((item) => item.id === nodeId);
      if (node) node.media = { id: `m-${nodeId}`, url: `https://img.berryon.ai/${nodeId}.png` };
      document.runs.push({
        ...base,
        id: `run-${++counter}`,
        nodeId,
        status: "succeeded",
        results: [
          {
            mediaId: `m-${nodeId}`,
            mediaType: "image",
            url: `https://img.berryon.ai/${nodeId}.png`,
          },
        ],
      } as never);
      return { status: "submitted" as const };
    },
    cancel: async () => undefined,
  };
  return { document, flow, gates, submitted };
}

function Harness({ flow }: { flow: ReturnType<typeof makeWorld>["flow"] }) {
  const [groupId, setGroupId] = React.useState<string | null>(null);
  const execution = useNodeFlowGroupExecution({
    flow: flow as never,
    groupId,
    billingEnabled: false,
  });
  const open = (id: string) => {
    execution.reset(id);
    setGroupId(id);
  };
  return React.createElement(
    React.Fragment,
    null,
    ...["ga", "gb"].map((id) =>
      React.createElement(
        "div",
        { key: id, "data-frame": id },
        React.createElement("button", { type: "button", onClick: () => open(id) }, `open ${id}`),
        React.createElement(NodeFlowGroupRunningBadge, { progress: execution.runningProgress[id] }),
      ),
    ),
    React.createElement(NodeFlowGroupExecutionDialog, {
      open: groupId !== null,
      onOpenChange: (next: boolean) => {
        if (!next) setGroupId(null);
      },
      groupId,
      document: flow.document,
      billingEnabled: false,
      ownedActiveNodeIds: execution.ownedActiveNodeIds,
      execution: execution.view,
      onConfirm: () => void execution.start(),
      onRetry: () => void execution.retry(),
      onCancel: () => void execution.cancel(),
    } as never),
  );
}

const flush = () => act(async () => new Promise((resolve) => setTimeout(resolve, 10)));
const badge = (view: ReturnType<typeof render>, id: string) =>
  view.container.querySelector(`[data-frame="${id}"] [role="status"]`)?.textContent ?? null;

test("two groups run in the background at the same time, each with its own progress", async () => {
  const world = makeWorld();
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const view = render(
    React.createElement(
      QueryClientProvider,
      { client },
      React.createElement(
        I18nextProvider,
        { i18n },
        React.createElement(Harness, { flow: world.flow }),
      ),
    ),
  );

  // Start group A, then send it to the background instead of stopping it.
  fireEvent.click(view.getByText("open ga"));
  await act(async () => {
    fireEvent.click(view.getByRole("button", { name: "Run group" }));
  });
  await flush();
  assert.deepEqual(world.submitted.sort(), ["a1", "a2"]);
  fireEvent.click(view.getByRole("button", { name: "Run in background" }));
  assert.equal(view.queryByRole("button", { name: "Stop run" }), null, "dialog closed");
  assert.equal(badge(view, "ga"), "Running 0/2");
  assert.equal(badge(view, "gb"), null, "only the running group shows a running state");

  // Group B is startable while A is still running and does not wait for it.
  fireEvent.click(view.getByText("open gb"));
  await act(async () => {
    fireEvent.click(view.getByRole("button", { name: "Run group" }));
  });
  await flush();
  assert.deepEqual(world.submitted.sort(), ["a1", "a2", "b1", "b2"]);
  fireEvent.click(view.getByRole("button", { name: "Run in background" }));
  assert.equal(badge(view, "ga"), "Running 0/2");
  assert.equal(badge(view, "gb"), "Running 0/2");

  // Reopening A shows its live progress and the stop action.
  fireEvent.click(view.getByText("open ga"));
  assert.ok(view.getByRole("button", { name: "Stop run" }));
  fireEvent.click(view.getByRole("button", { name: "Run in background" }));

  await act(async () => {
    world.gates.get("a1")?.();
  });
  await flush();
  assert.equal(badge(view, "ga"), "Running 1/2");
  assert.equal(badge(view, "gb"), "Running 0/2");

  await act(async () => {
    for (const id of ["a2", "b1", "b2"]) world.gates.get(id)?.();
  });
  await flush();
  assert.equal(badge(view, "ga"), null);
  assert.equal(badge(view, "gb"), null);
});
