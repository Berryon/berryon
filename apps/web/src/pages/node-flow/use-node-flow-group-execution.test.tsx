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
import type { NodeFlowRunApproval, NodeFlowRunOutcome } from "./use-node-flow";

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
    run: async (nodeId: string, _approval?: NodeFlowRunApproval): Promise<NodeFlowRunOutcome> => {
      calls.push(nodeId);
      setStatus(nodeId, nextStatus.get(nodeId) ?? "succeeded");
      return { status: "submitted" as const };
    },
    cancel: async (nodeId: string): Promise<"cancelled" | "unavailable"> => {
      calls.push(`cancel:${nodeId}`);
      return "cancelled";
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

test("a failed member skips its dependants and retry reruns it, then the rest", async () => {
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
  // Reopening the dialog resets a finished view, but a failed one keeps its retry.
  act(() => result.current.reset("g1"));
  assert.equal(result.current.view.phase, "failed");
  assert.equal(result.current.view.failedNodeId, "a");
  flow.nextStatus.set("a", "succeeded");
  await act(async () => {
    await result.current.retry();
  });
  // Retry runs the plan again: the failed member is rerun and its dependant follows.
  assert.deepEqual(calls, ["a", "a", "b"]);
  assert.equal(result.current.view.phase, "completed");
  assert.equal(result.current.view.failedNodeId, null);
  act(() => result.current.reset("g1"));
  assert.equal(result.current.view.phase, "idle");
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
    const outcome = await run(nodeId);
    inFlight -= 1;
    return outcome;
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
    return run(nodeId);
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
    return { status: "submitted" as const };
  };
  flow.flow.cancel = async (nodeId: string) => {
    calls.push(`cancel:${nodeId}`);
    const record = flow.document.runs.find((item) => item.nodeId === nodeId);
    if (record) record.status = "cancelled";
    return "cancelled";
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

test("a blocked run with a stale succeeded run never counts as success and spares dependants", async () => {
  const flow = makeFlow({}, true);
  // `a` succeeded earlier, but its media was cleared, so the group has to run it again.
  flow.setStatus("a", "succeeded");
  const a = flow.document.nodes.find((node) => node.id === "a");
  assert.ok(a);
  a.media = null;
  flow.flow.run = async (nodeId: string) => {
    calls.push(nodeId);
    // First-purchase dialog dismissed / save conflict: nothing new was started.
    return { status: "blocked" as const };
  };
  const { result } = renderExecution(flow, "g1");
  assert.equal(result.current.plan?.canRun, true);
  await act(async () => {
    await result.current.start();
  });
  assert.deepEqual(calls, ["a"]);
  assert.equal(result.current.view.phase, "failed");
  assert.equal(result.current.view.failedNodeId, "a");
  assert.deepEqual(result.current.view.blockedNodeIds, ["b"]);
});

test("a failed run outcome fails the step and skips its dependants", async () => {
  const flow = makeFlow({}, true);
  flow.flow.run = async (nodeId: string) => {
    calls.push(nodeId);
    return { status: "failed" as const, error: "saveFailed" };
  };
  const { result } = renderExecution(flow, "g1");
  await act(async () => {
    await result.current.start();
  });
  assert.deepEqual(calls, ["a"]);
  assert.equal(result.current.view.phase, "failed");
  assert.deepEqual(result.current.view.blockedNodeIds, ["b"]);
});

test("running progress counts finished steps of the running group only", async () => {
  const flow = makeFlow({}, true);
  const other = imageNode("c");
  flow.document.nodes.push(other);
  flow.document.groups?.push({ id: "g2", title: "Other", nodeIds: ["c"], color: "blue" });
  let release: () => void = () => undefined;
  const gate = new Promise<void>((resolve) => {
    release = resolve;
  });
  const run = flow.flow.run;
  flow.flow.run = async (nodeId: string) => {
    if (nodeId === "b") await gate;
    return run(nodeId);
  };
  const { result } = renderExecution(flow, "g1");
  let started: Promise<void> = Promise.resolve();
  await act(async () => {
    started = result.current.start();
    await new Promise((resolve) => setTimeout(resolve, 20));
  });
  assert.deepEqual(result.current.runningProgress, { g1: { done: 1, total: 2 } });
  release();
  await act(async () => {
    await started;
  });
  assert.deepEqual(result.current.runningProgress, {});
});

test("retrying after the failed node was deleted leaves running state and reports", async () => {
  const flow = makeFlow({}, true);
  flow.nextStatus.set("a", "failed");
  const { result } = renderExecution(flow, "g1");
  await act(async () => {
    await result.current.start();
  });
  assert.equal(result.current.view.failedNodeId, "a");
  flow.document.nodes = flow.document.nodes.filter((node) => node.id !== "a");
  const group = flow.document.groups?.[0];
  assert.ok(group);
  group.nodeIds = group.nodeIds.filter((id) => id !== "a");
  flow.document.edges = [];
  calls.length = 0;
  await act(async () => {
    await result.current.retry();
  });
  assert.deepEqual(calls, []);
  assert.notEqual(result.current.view.phase, "running");
  assert.equal(result.current.view.failedNodeId, null);
});

test("an unexpected throw while retrying ends the run as failed instead of stuck running", async () => {
  const flow = makeFlow({}, true);
  flow.nextStatus.set("a", "failed");
  const { result } = renderExecution(flow, "g1");
  await act(async () => {
    await result.current.start();
  });
  assert.equal(result.current.view.phase, "failed");
  const document = flow.document;
  let reads = 0;
  // The retry plan reads the document once; every later read (the runner's status check) throws.
  flow.flow.readDocument = () => {
    reads += 1;
    if (reads > 1) throw new Error("boom");
    return document;
  };
  await act(async () => {
    await result.current.retry();
  });
  assert.equal(result.current.view.phase, "failed");
  assert.deepEqual(result.current.view.activeNodeIds, []);
  assert.deepEqual(result.current.runningProgress, {});
  // The group is runnable again: a later start is not rejected as "already running".
  flow.flow.readDocument = () => document;
  flow.nextStatus.set("a", "succeeded");
  await act(async () => {
    await result.current.start();
  });
  assert.equal(result.current.view.phase, "completed");
});

test("a changed downstream input pauses the confirmed plan, even when the price stays the same", async () => {
  for (const changePrice of [false, true]) {
    const flow = makeFlow({}, true);
    const originalRun = flow.flow.run;
    flow.flow.run = async (id, approval) => {
      assert.ok(approval?.signal);
      assert.ok(approval.approvedMicroUsd);
      const outcome = await originalRun(id);
      if (id === "a") {
        const draft = flow.document.nodes[1].draft;
        if (changePrice) draft.count = 4;
        else draft.prompt = "A new prompt";
      }
      return outcome;
    };
    const { result, unmount } = renderExecution(flow, "g1");
    const old = result.current.plan?.totalMicroUsd;
    await act(async () => {
      await result.current.start();
    });
    assert.deepEqual(calls, ["a"]);
    assert.equal(result.current.view.phase, "changed");
    assert.equal(result.current.view.confirmedTotalMicroUsd, old);
    act(() => result.current.reset("g1"));
    assert.equal(result.current.view.phase, "changed");
    await act(async () => {
      await result.current.start();
    });
    assert.deepEqual(calls, ["a", "b"]);
    assert.equal(result.current.view.phase, "completed");
    calls.length = 0;
    unmount();
  }
});

test("deleting a pending member blocks its dependants, even if the edges disappeared", async () => {
  const flow = makeFlow({}, true);
  flow.document.nodes.push(imageNode("c"));
  flow.document.groups![0].nodeIds.push("c");
  flow.document.edges.push({ id: "bc", source: "b", target: "c" });
  const run = flow.flow.run;
  flow.flow.run = async (id) => {
    const outcome = await run(id);
    flow.document.nodes = flow.document.nodes.filter((n) => n.id !== "b");
    flow.document.edges = [];
    return outcome;
  };
  const { result } = renderExecution(flow, "g1");
  await act(async () => {
    await result.current.start();
  });
  assert.deepEqual(calls, ["a"]);
  assert.equal(result.current.view.phase, "failed");
  assert.equal(result.current.view.failedNodeId, "b");
  assert.deepEqual(result.current.view.blockedNodeIds, ["c"]);
});

test("a stop during POST waits for the server refusal and reports it on the submitted member", async () => {
  const flow = makeFlow({}, true);
  let release!: () => void;
  const post = new Promise<void>((resolve) => {
    release = resolve;
  });
  flow.flow.run = async (id) => {
    calls.push(id);
    await post;
    flow.setStatus(id, "running");
    return { status: "submitted" };
  };
  flow.flow.cancel = async (id) => {
    calls.push(`cancel:${id}`);
    return "unavailable";
  };
  const { result } = renderExecution(flow, "g1");
  let running!: Promise<void>;
  await act(async () => {
    running = result.current.start();
    await Promise.resolve();
  });
  await act(async () => {
    await result.current.cancel();
    release();
    await running;
  });
  assert.deepEqual(calls, ["a", "cancel:a"]);
  assert.equal(result.current.view.phase, "stopped");
  assert.deepEqual(result.current.view.cancelUnavailableNodeIds, ["a"]);
});

test("a server price increase replaces the group preflight and requires a fresh approval", async () => {
  const flow = makeFlow({}, true);
  const original = flow.flow.run;
  let rejected = false;
  flow.flow.run = async (id, approval) => {
    if (!rejected) {
      rejected = true;
      flow.setStatus(id, "failed");
      return {
        status: "failed",
        runId: "run-1",
        errorCode: "QUOTE_CHANGED",
        quoteMicroUsd: 900000,
      };
    }
    if (id === "a") {
      assert.equal(approval?.approvedMicroUsd, 900000);
      assert.equal(approval?.requoteRunId, "run-1");
      // A reconfirmed submission replaces the existing failed record in place.
      const outcome = await original(id);
      const updated = flow.document.runs.pop()!;
      flow.document.runs[0] = { ...updated, id: approval.requoteRunId };
      return { ...outcome, runId: approval.requoteRunId };
    }
    return original(id);
  };
  const { result } = renderExecution(flow, "g1");
  await act(async () => {
    await result.current.start();
  });
  assert.deepEqual(calls, []);
  assert.equal(result.current.view.phase, "changed");
  assert.equal(result.current.plan?.steps[0].microUsd, 900000);
  await act(async () => {
    await result.current.start();
  });
  assert.deepEqual(calls, ["a", "b"]);
});

test("a lost upstream reference during a requote pauses the group without binding a stale price", async () => {
  const flow = makeFlow({}, true);
  const original = flow.flow.run;
  flow.flow.run = async (id, approval) => {
    if (id === "a") return original(id, approval);
    flow.setStatus(id, "failed");
    flow.document.nodes[0].media = null;
    return { status: "failed", errorCode: "QUOTE_CHANGED", quoteMicroUsd: 900_000 };
  };
  flow.document.nodes[1] = createNodeFlowNode("video", { x: 0, y: 0 }, { id: "b", prompt: "move" });
  const { result } = renderExecution(flow, "g1");
  await act(async () => {
    await result.current.start();
  });
  assert.deepEqual(calls, ["a"]);
  assert.equal(result.current.view.phase, "changed");
  assert.equal(result.current.view.requotes?.has("b"), false);
});

test("disbanding a group or removing a member prevents further background submissions", async () => {
  for (const remaining of [null, ["a"], ["b"]]) {
    const flow = makeFlow({}, true);
    const run = flow.flow.run;
    flow.flow.run = async (id) => {
      const outcome = await run(id);
      if (!remaining) flow.document.groups = [];
      else flow.document.groups![0].nodeIds = remaining;
      return outcome;
    };
    const { result, unmount } = renderExecution(flow, "g1");
    await act(async () => {
      await result.current.start();
    });
    assert.deepEqual(calls, ["a"]);
    assert.notEqual(result.current.view.phase, "running");
    calls.length = 0;
    unmount();
  }
});

test("a group opened before the Muse deadline refreshes and rejects the old confirmation", async (t) => {
  let now = Date.parse("2026-12-31T23:59:59.999Z");
  t.mock.method(Date, "now", () => now);
  const flow = makeFlow();
  flow.document.nodes[0] = createNodeFlowNode(
    "video",
    { x: 0, y: 0 },
    {
      id: "a",
      prompt: "move",
      video: {
        model: "muse-video-2",
        mode: "text",
        duration: 5,
        aspectRatio: "16:9",
        resolution: "720p",
      },
    },
  );
  const { result } = renderExecution(flow, "g1");
  const oldStart = result.current.start;
  assert.equal(result.current.plan?.steps[0].microUsd, 240_000);
  now++;
  act(() => {
    window.dispatchEvent(new window.Event("focus"));
  });
  assert.equal(result.current.plan?.steps[0].microUsd, 480_000);
  await act(async () => {
    await oldStart();
  });
  assert.equal(result.current.view.phase, "changed");
  assert.deepEqual(calls, []);
  const original = flow.flow.run;
  flow.flow.run = async (id, approval) => {
    if (id === "a") assert.equal(approval?.approvedMicroUsd, 480_000);
    return original(id, approval);
  };
  await act(async () => {
    await result.current.start();
  });
  assert.deepEqual(calls, ["a", "b"]);
});
