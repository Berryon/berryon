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

function makeFlow(initialStatuses: Record<string, Status> = {}) {
  const nodes = [imageNode("a"), imageNode("b")];
  const document = makeDocument(nodes);
  const statuses = new Map<string, Status>(Object.entries(initialStatuses));
  const owner = createNodeFlowDocument();
  owner.nodes.push(imageNode("owner"));
  const base = createNodeFlowRun(owner, "owner", PROJECT_ID);
  let counter = 0;
  const setStatus = (nodeId: string, status: Status) => {
    statuses.set(nodeId, status);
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
  await act(async () => {
    await result.current.start();
  });
  assert.deepEqual(calls, ["a", "b"]);
  assert.equal(result.current.view.phase, "completed");
  assert.equal(result.current.view.failedNodeId, null);
  assert.equal(
    result.current.view.confirmedTotalMicroUsd,
    result.current.plan?.totalMicroUsd ?? null,
  );
});

test("blocked groups never call the guarded run path", async () => {
  const flow = makeFlow();
  flow.document.nodes.push(
    createNodeFlowNode("text", { x: 0, y: 0 }, { id: "t", title: "T", text: "", prompt: "" }),
  );
  const group = flow.document.groups?.[0];
  assert.ok(group);
  group.nodeIds.push("t");
  const { result } = renderExecution(flow, "g1");
  assert.equal(result.current.plan?.canRun, false);
  await act(async () => {
    await result.current.start();
  });
  assert.deepEqual(calls, []);
  assert.equal(result.current.view.phase, "idle");
});

test("a failed member stops the run and retry reruns only that member", async () => {
  const flow = makeFlow({});
  flow.nextStatus.set("a", "failed");
  const { result } = renderExecution(flow, "g1");
  await act(async () => {
    await result.current.start();
  });
  assert.deepEqual(calls, ["a"]);
  assert.equal(result.current.view.phase, "failed");
  assert.equal(result.current.view.failedNodeId, "a");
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
