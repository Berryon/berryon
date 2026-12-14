import assert from "node:assert/strict";
import test, { after, afterEach, beforeEach } from "node:test";
import {
  createNodeFlowDocument,
  type NodeFlowDocument,
  type NodeFlowNode,
  type NodeFlowRunRecord,
} from "@repo/shared";
import { installDomTestGlobals } from "@/lib/dom-test-setup";
import { createNodeFlowNode, createNodeFlowRun } from "@/lib/node-flow";

const dom = installDomTestGlobals();
const React = await import("react");
const { act, cleanup, renderHook } = await import("@testing-library/react");
const { QueryClient, QueryClientProvider } = await import("@tanstack/react-query");
const { I18nextProvider } = await import("react-i18next");
const i18next = await import("i18next");
const { nodeFlow: nodeFlowEn } = await import("@/locales/en/node-flow");
const { useNodeFlowGroupExecution } = await import("./use-node-flow-group-execution");

const i18n = i18next.createInstance();
await i18n.init({
  lng: "en",
  fallbackLng: "en",
  defaultNS: "nodeFlow",
  resources: { en: { nodeFlow: nodeFlowEn } },
});

const PROJECT_ID = "11111111-1111-4111-8111-111111111111";

function imageNode(id: string): NodeFlowNode {
  return createNodeFlowNode("image", { x: 0, y: 0 }, { id, title: `Node ${id}`, prompt: "p" });
}

function makeDocument(nodes: NodeFlowNode[]): NodeFlowDocument {
  const document = createNodeFlowDocument();
  document.nodes.push(...nodes);
  document.groups = [
    { id: "g1", title: "Group", nodeIds: nodes.map((node) => node.id), color: "blue" },
  ];
  return document;
}

type Status = NodeFlowRunRecord["status"];
const calls: string[] = [];

function makeFlow(initialStatuses: Record<string, Status> = {}, chain = false) {
  const nodes = [imageNode("a"), imageNode("b")];
  const document = makeDocument(nodes);
  if (chain) document.edges.push({ id: "ab", source: "a", target: "b" });
  const statuses = new Map<string, Status>(Object.entries(initialStatuses));
  const owner = createNodeFlowDocument();
  owner.nodes.push(imageNode("owner"));
  const base = createNodeFlowRun(owner, "owner", PROJECT_ID);
  let counter = 0;
  const setStatus = (nodeId: string, status: Status) => {
    statuses.set(nodeId, status);
    // Mirror `applyNodeFlowTask`: a succeeded run leaves media on the node.
    const owner = document.nodes.find((node) => node.id === nodeId);
    if (owner && status === "succeeded") {
      owner.media = { id: `media-${nodeId}`, url: `https://img.berryon.ai/${nodeId}.png` };
    }
    document.runs.push({
      ...base,
      id: `run-${++counter}`,
      nodeId,
      status,
      ...(status === "succeeded"
        ? {
            results: [
              {
                mediaId: `media-${nodeId}`,
                mediaType: "image",
                url: `https://img.berryon.ai/${nodeId}.png`,
              },
            ],
          }
        : {}),
    } as never);
  };
  const flow = {
    document,
    readDocument: () => document,
    run: async (nodeId: string) => {
      calls.push(nodeId);
      setStatus(nodeId, nextStatus.get(nodeId) ?? "succeeded");
    },
    cancel: async (nodeId: string) => {
      calls.push(`cancel:${nodeId}`);
    },
  };
  const nextStatus = new Map<string, Status>();
  return { document, flow, statuses, nextStatus, setStatus };
}

function renderExecution(
  flow: ReturnType<typeof makeFlow>,
  groupId: string | null,
  availableMicroUsd = 10_000_000,
) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return renderHook(
    () =>
      useNodeFlowGroupExecution({
        flow: flow.flow as never,
        groupId,
        availableMicroUsd,
      }),
    {
      wrapper: ({ children }: { children: React.ReactNode }) =>
        React.createElement(
          QueryClientProvider,
          { client },
          React.createElement(I18nextProvider, { i18n }, children),
        ),
    },
  );
}

beforeEach(() => {
  calls.length = 0;
  cleanup();
});
afterEach(() => cleanup());
after(() => dom.restore());

test("start runs the pending members in planner order and reports completion", async () => {
  const flow = makeFlow();
  const { result } = renderExecution(flow, "g1");
  assert.equal(result.current.plan?.canRun, true);
  const plannedTotal = result.current.plan?.totalMicroUsd ?? null;
  await act(async () => {
    await result.current.start();
  });
  assert.deepEqual(calls, ["a", "b"]);
  assert.equal(result.current.view.phase, "completed");
  assert.equal(result.current.view.failedNodeId, null);
  assert.equal(result.current.view.confirmedTotalMicroUsd, plannedTotal);
});

test("blocked groups never call the guarded run path", async () => {
  const flow = makeFlow();
  const empty = flow.document.nodes[0];
  assert.ok(empty && empty.type === "image");
  empty.draft.prompt = "";
  const { result } = renderExecution(flow, "g1");
  assert.equal(result.current.plan?.canRun, false);
  await act(async () => {
    await result.current.start();
  });
  assert.deepEqual(calls, []);
  assert.equal(result.current.view.phase, "idle");
});

test("a failed member stops the run and retry reruns only that member", async () => {
  const flow = makeFlow({}, true);
  flow.nextStatus.set("a", "failed");
  const { result } = renderExecution(flow, "g1");
  await act(async () => {
    await result.current.start();
  });
  assert.deepEqual(calls, ["a"]);
  assert.equal(result.current.view.phase, "failed");
  assert.equal(result.current.view.failedNodeId, "a");
  assert.deepEqual(result.current.view.blockedNodeIds, ["b"]);
  flow.nextStatus.set("a", "succeeded");
  await act(async () => {
    await result.current.retry();
  });
  // Retry reruns the failed member, then resumes the remaining pending members (a is skipped).
  assert.deepEqual(calls, ["a", "a", "b"]);
  assert.equal(result.current.view.phase, "completed");
  assert.equal(result.current.view.failedNodeId, null);
});

test("no group means no plan and no-op start", async () => {
  const flow = makeFlow();
  const { result } = renderExecution(flow, null);
  assert.equal(result.current.plan, null);
  await act(async () => {
    await result.current.start();
  });
  assert.deepEqual(calls, []);
  assert.equal(result.current.view.phase, "idle");
});

test("a group containing a text node runs its image members and skips the text", async () => {
  const flow = makeFlow();
  flow.document.nodes.push(
    createNodeFlowNode("text", { x: 0, y: 0 }, { id: "t", title: "T", text: "style", prompt: "" }),
  );
  flow.document.edges.push({ id: "ta", source: "t", target: "a" });
  flow.document.groups?.[0]?.nodeIds.push("t");
  const { result } = renderExecution(flow, "g1");
  assert.equal(result.current.plan?.canRun, true);
  await act(async () => {
    await result.current.start();
  });
  assert.deepEqual([...calls].sort(), ["a", "b"]);
  assert.equal(result.current.view.phase, "completed");
});

test("independent members run concurrently within one group", async () => {
  const flow = makeFlow();
  let inFlight = 0;
  let maxInFlight = 0;
  const run = flow.flow.run;
  flow.flow.run = async (nodeId: string) => {
    inFlight += 1;
    maxInFlight = Math.max(maxInFlight, inFlight);
    await new Promise((resolve) => setTimeout(resolve, 5));
    await run(nodeId);
    inFlight -= 1;
  };
  const { result } = renderExecution(flow, "g1");
  await act(async () => {
    await result.current.start();
  });
  assert.equal(maxInFlight, 2);
  assert.equal(result.current.view.phase, "completed");
});

test("each group keeps its own view while another group runs", async () => {
  const flow = makeFlow();
  const other = imageNode("c");
  flow.document.nodes.push(other);
  flow.document.groups?.push({ id: "g2", title: "Other", nodeIds: ["c"], color: "blue" });
  let release: () => void = () => undefined;
  const gate = new Promise<void>((resolve) => {
    release = resolve;
  });
  const run = flow.flow.run;
  flow.flow.run = async (nodeId: string) => {
    if (nodeId === "a") await gate;
    await run(nodeId);
  };
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const rendered = renderHook(
    ({ groupId }: { groupId: string }) =>
      useNodeFlowGroupExecution({
        flow: flow.flow as never,
        groupId,
        availableMicroUsd: 10_000_000,
      }),
    {
      initialProps: { groupId: "g1" },
      wrapper: ({ children }: { children: React.ReactNode }) =>
        React.createElement(
          QueryClientProvider,
          { client },
          React.createElement(I18nextProvider, { i18n }, children),
        ),
    },
  );
  let first: Promise<void> = Promise.resolve();
  await act(async () => {
    first = rendered.result.current.start();
    await new Promise((resolve) => setTimeout(resolve, 10));
  });
  assert.equal(rendered.result.current.view.phase, "running");
  rendered.rerender({ groupId: "g2" });
  // The second group is idle, still runnable, and not blocked by the first group's active node.
  assert.equal(rendered.result.current.view.phase, "idle");
  assert.equal(rendered.result.current.plan?.canRun, true);
  await act(async () => {
    await rendered.result.current.start();
  });
  assert.equal(rendered.result.current.view.phase, "completed");
  rendered.rerender({ groupId: "g1" });
  assert.equal(rendered.result.current.view.phase, "running");
  release();
  await act(async () => {
    await first;
  });
  assert.equal(rendered.result.current.view.phase, "completed");
});

test("cancel stops every in-flight member of the group", async () => {
  const flow = makeFlow();
  flow.flow.run = async (nodeId: string) => {
    calls.push(nodeId);
    // Leave the node active until it is cancelled.
    const owner = createNodeFlowDocument();
    owner.nodes.push(imageNode("owner"));
    flow.document.runs.push({
      ...createNodeFlowRun(owner, "owner", PROJECT_ID),
      id: `run-${nodeId}`,
      nodeId,
      status: "running",
    } as never);
  };
  flow.flow.cancel = async (nodeId: string) => {
    calls.push(`cancel:${nodeId}`);
    const record = flow.document.runs.find((item) => item.nodeId === nodeId);
    if (record) record.status = "cancelled";
  };
  const { result } = renderExecution(flow, "g1");
  let started: Promise<void> = Promise.resolve();
  await act(async () => {
    started = result.current.start();
    await new Promise((resolve) => setTimeout(resolve, 20));
  });
  assert.deepEqual([...result.current.view.activeNodeIds].sort(), ["a", "b"]);
  await act(async () => {
    await result.current.cancel();
    await started;
  });
  assert.deepEqual(calls.filter((call) => call.startsWith("cancel:")).sort(), [
    "cancel:a",
    "cancel:b",
  ]);
  assert.equal(result.current.view.phase, "cancelled");
});
