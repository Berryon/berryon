import assert from "node:assert/strict";
import test, { after, afterEach } from "node:test";
import { createNodeFlowDocument, type FlowApproval, type RequestFlowRunAction } from "@repo/shared";
import { installDomTestGlobals } from "@/lib/dom-test-setup";
import { createNodeFlowNode, createNodeFlowRun } from "@/lib/node-flow";
import type { NodeFlowRunApproval } from "./use-node-flow";

const dom = installDomTestGlobals();
const { act, cleanup, renderHook, waitFor } = await import("@testing-library/react");
const { QueryClient, QueryClientProvider } = await import("@tanstack/react-query");
const { I18nextProvider } = await import("react-i18next");
const i18n = (await import("i18next")).createInstance();
await i18n.init({ lng: "en", resources: {} });
const { useFlowAgentRun } = await import("./use-flow-agent-run");
const { useRechargeStore } = await import("@/stores/use-recharge-store");
const { flowTopUp } = await import("@/lib/flow-agent-top-up");
const { ApiError } = await import("@/lib/api");
afterEach(() => {
  cleanup();
  useRechargeStore.getState().close();
  window.sessionStorage.clear();
});
after(() => dom.restore());

const projectId = "11111111-1111-4111-8111-111111111111";

function setup(
  outcomes: Record<string, "succeeded" | "failed" | "blocked"> = {},
  feed?: unknown,
  balance = 100_000_000,
) {
  const document = createNodeFlowDocument();
  for (const id of ["a", "b"])
    document.nodes.push(
      createNodeFlowNode("image", { x: 0, y: 0 }, { id, title: `Node ${id}`, prompt: "p" }),
    );
  document.edges.push({ id: "ab", source: "a", target: "b", order: 0 });
  const owner = createNodeFlowDocument();
  owner.nodes.push(createNodeFlowNode("image", { x: 0, y: 0 }, { id: "owner", prompt: "p" }));
  const base = createNodeFlowRun(owner, "owner", projectId);
  const paid: Array<{ nodeId: string; cap?: number }> = [];
  const flow = {
    document,
    save: async () => true,
    readDocument: () => document,
    cancel: async () => "cancelled",
    run: async (nodeId: string, approval: NodeFlowRunApproval) => {
      paid.push({ nodeId, cap: approval.approvedMicroUsd });
      const status = outcomes[nodeId] ?? "succeeded";
      if (status === "blocked") return { status };
      const url = `https://img.berryon.ai/${nodeId}-${paid.length}.png`;
      const run = { ...base, id: crypto.randomUUID(), nodeId };
      document.runs.push({
        ...run,
        status,
        error: status === "failed" ? "Blocked by the provider" : null,
        results: status === "failed" ? [] : [{ mediaId: "m", mediaType: "image", url }],
      } as never);
      if (status === "succeeded")
        document.nodes.find((node) => node.id === nodeId)!.media = { id: "m", url };
      return { status: "submitted", runId: run.id };
    },
  };
  const queryClient = new QueryClient();
  const hook = renderHook(
    () => useFlowAgentRun({ flow: flow as never, feed: feed as never, availableMicroUsd: balance }),
    {
      wrapper: ({ children }) => (
        <QueryClientProvider client={queryClient}>
          <I18nextProvider i18n={i18n}>{children}</I18nextProvider>
        </QueryClientProvider>
      ),
    },
  );
  return {
    ...hook,
    paid,
    document,
    queryClient,
    setBalance: (amount: number) => {
      balance = amount;
      hook.rerender();
    },
  };
}

const request = (extra: Partial<RequestFlowRunAction> = {}): RequestFlowRunAction => ({
  _type: "request_flow_run",
  runId: projectId,
  projectId,
  toolCallId: "call",
  nodeIds: ["a", "b"],
  regenerate: false,
  expectedRevisions: {},
  ...extra,
});

test("nothing is submitted until the user approves, then each node is paid once with its cap", async () => {
  const { result, paid } = setup();
  const totals: Array<number | null> = [];
  act(() => {
    const submitted = result.current.submit(request());
    assert.ok("receipt" in submitted);
    assert.equal(submitted.receipt.state, "awaiting_approval");
    totals.push(submitted.receipt.totalMicroUsd);
  });
  await new Promise((resolve) => setTimeout(resolve, 20));
  assert.equal(paid.length, 0);
  await act(async () => {
    await Promise.all([result.current.approve(), result.current.approve()]);
  });
  assert.deepEqual(
    paid.map((call) => call.nodeId),
    ["a", "b"],
  );
  assert.equal(
    paid.reduce((sum, call) => sum + (call.cap ?? Number.NaN), 0),
    totals[0],
  );
  assert.equal(result.current.report, null);
  assert.equal(result.current.request, null);
});

test("dismissing a request spends nothing", () => {
  const { result, paid } = setup();
  act(() => void result.current.submit(request()));
  act(() => result.current.dismiss());
  assert.equal(result.current.request, null);
  assert.deepEqual(paid, []);
});

test("switching modes never submits a pending proposal or replays a started one", async () => {
  const { result, paid } = setup();
  assert.equal(result.current.mode, "manual");
  act(() => void result.current.submit(request()));
  act(() => result.current.setMode("automatic"));
  assert.equal(paid.length, 0);
  act(() => result.current.dismiss());
  const next = request({ toolCallId: "new" });
  act(() => {
    const first = result.current.submit(next);
    assert.equal("receipt" in first && first.receipt.state, "started");
    assert.ok("error" in result.current.submit(request({ toolCallId: "race" })));
  });
  await waitFor(() => assert.equal(result.current.running, false));
  act(() => result.current.setMode("manual"));
  act(() => result.current.setMode("automatic"));
  assert.ok("error" in result.current.submit(next));
  assert.equal(paid.length, 2);
});

test("a failure is reported with its cause, and dependants are not charged", async () => {
  const { result, paid } = setup({ a: "failed" });
  act(() => void result.current.submit(request()));
  await act(async () => {
    await result.current.approve();
  });
  assert.equal(paid.length, 1);
  assert.deepEqual(result.current.report?.nodes, [
    { nodeId: "a", title: "Node a", result: "failed", error: "Blocked by the provider" },
    { nodeId: "b", title: "Node b", result: "not_started" },
  ]);
  assert.ok(result.current.request, "the card stays so the user can retry");
});

test("a success is reported only when the Agent planned a next step", async () => {
  const { result } = setup();
  act(() => void result.current.submit(request({ followUp: "Generate the videos" })));
  await act(async () => {
    await result.current.approve();
  });
  assert.equal(result.current.report?.followUp, "Generate the videos");
  assert.deepEqual(
    result.current.report?.nodes.map((node) => node.result),
    ["succeeded", "succeeded"],
  );
});

test("a run stopped before submission stays on the card without calling the Agent", async () => {
  const { result } = setup({ a: "blocked" });
  act(() => void result.current.submit(request({ followUp: "Generate the videos" })));
  await act(async () => {
    await result.current.approve();
  });
  assert.equal(result.current.report, null);
  assert.ok(result.current.request);
});

test("an uncertain server start holds the approval, replays the same command and debits exactly once", async () => {
  const sent: FlowApproval[] = [];
  const feed = {
    projectId,
    list: { enabled: true, revision: 0, runs: [] },
    refresh: async () => {},
    approve: async (input: FlowApproval) => {
      sent.push(input);
      if (sent.length === 1) throw new Error("offline");
      return true;
    },
  };
  const { result, paid, setBalance } = setup({}, feed);
  act(() => result.current.setMode("automatic"));
  act(() => {
    const ack = result.current.submit(
      request({ regenerate: true, automaticRedo: true, followUp: "Next" }),
    );
    assert.equal("receipt" in ack && ack.receipt.state, "awaiting_approval");
  });
  await waitFor(() => assert.equal(result.current.problem, "unconfirmed"));
  assert.equal(result.current.held, true);
  assert.ok("error" in result.current.submit(request({ toolCallId: "race" })));
  setBalance(0);
  await act(async () => {
    await Promise.all([result.current.approve(), result.current.approve()]);
  });
  assert.equal(sent.length, 2);
  assert.deepEqual(sent[0], sent[1]);
  assert.equal(result.current.startedHere(sent[0].groupId), true);
  assert.equal(result.current.startedHere("flow-agent:other"), false);
  assert.deepEqual(sent[0].baselines, { a: null, b: null });
  const { proposal } = sent[0];
  assert.equal(proposal?._type === "request_flow_run" && proposal.automaticRedo, true);
  assert.equal(result.current.held, false);
  assert.equal(result.current.report, null);
  assert.deepEqual(paid, []);
});
test("an unaccepted purchase never falls back to browser generation", async () => {
  const feed = {
    projectId,
    list: { enabled: true, revision: 0, runs: [] },
    refresh: async () => {},
    approve: async () => false,
  };
  const { result, paid } = setup({}, feed);
  act(() => result.current.setMode("automatic"));
  act(() => void result.current.submit(request()));
  await waitFor(() => assert.equal(result.current.running, false));
  assert.equal(result.current.held, false);
  assert.ok(result.current.request);
  assert.deepEqual(paid, []);
});

test("a second tab restores a proposal without auto-starting, even in automatic mode", async () => {
  let sends = 0;
  const feed = {
    projectId,
    list: { enabled: true, revision: 0, runs: [], proposal: request() },
    refresh: async () => {},
    approve: async () => {
      sends++;
      return true;
    },
  };
  const { result, paid } = setup({}, feed);
  act(() => result.current.setMode("automatic"));
  assert.ok(result.current.request);
  assert.equal(sends, 0);
  await act(async () => {
    await result.current.approve();
  });
  assert.equal(sends, 1);
  assert.deepEqual(paid, []);
});
test("a lost response reconciles a held approval once from the feed without submitting again", async () => {
  let command: FlowApproval | undefined;
  const runs: unknown[] = [];
  const feed = {
    projectId,
    list: { enabled: true, revision: 0, runs },
    refresh: async () => {},
    approve: async (input: FlowApproval) => {
      command = input;
      throw new Error("lost");
    },
  };
  const { result, rerender } = setup({}, feed);
  act(() => result.current.setMode("automatic"));
  act(() => void result.current.submit(request()));
  await waitFor(() => assert.equal(result.current.problem, "unconfirmed"));
  assert.ok(command);
  runs.push({
    groupId: command.groupId,
    approvalId: command.approvalId,
    agent: {},
    status: "completed",
    steps: [],
  });
  rerender();
  rerender();
  assert.equal(result.current.held, false);
  assert.equal(result.current.request, null);
  assert.equal(result.current.report, null);
});

function rechargeFeed(enabled = true) {
  const sent: FlowApproval[] = [];
  return {
    ownerId: "owner",
    projectId,
    sent,
    list: {
      enabled,
      revision: 0,
      runs: [],
      proposal: undefined as RequestFlowRunAction | undefined,
    },
    refresh: async () => {},
    approve: async (input: FlowApproval) => {
      sent.push(input);
      return true;
    },
  };
}

for (const server of [true, false]) {
  test(`a shortfall returns a proposal and top-up survives remount once with server=${server}`, async () => {
    const feed = rechargeFeed(server);
    const first = setup({}, feed, 0);
    act(() => first.result.current.setMode("automatic"));
    act(() => {
      const result = first.result.current.submit(request());
      assert.equal("receipt" in result && result.receipt.state, "awaiting_approval");
    });
    assert.deepEqual(first.result.current.plan?.reasons, ["insufficientBalance"]);
    act(() => first.result.current.recharge());
    assert.equal(useRechargeStore.getState().reason, "insufficient_balance");
    first.unmount();
    useRechargeStore.getState().close();
    if (server) feed.list.proposal = request();
    const next = setup({}, feed, 0);
    assert.equal(next.result.current.mode, "manual");
    assert.ok(next.result.current.request);
    assert.equal(feed.sent.length, 0);
    next.setBalance(100_000_000);
    await waitFor(() => assert.equal(next.result.current.request, null));
    next.rerender();
    next.rerender();
    assert.equal(feed.sent.length, server ? 1 : 0);
    assert.equal(next.paid.length, server ? 0 : 2);
    assert.equal(flowTopUp(feed.ownerId, projectId).read(), undefined);
  });
}

for (const change of ["price", "revision", "document", "dismiss", "expired"]) {
  test(`top-up authorization is dropped on ${change}`, async () => {
    const feed = rechargeFeed();
    feed.list.proposal = request();
    const hook = setup({}, feed, 0);
    const topUp = flowTopUp(feed.ownerId, projectId);
    act(() => hook.result.current.recharge());
    const stored = topUp.read()!;
    assert.ok(stored);
    if (change === "price") topUp.remember({ ...stored, total: stored.total + 1 });
    if (change === "document") hook.document.revision++;
    if (change === "revision") hook.document.nodes[0].draft.prompt = "new";
    if (change === "dismiss") act(() => hook.result.current.dismiss());
    if (change === "expired") {
      const key = window.sessionStorage.key(0)!;
      window.sessionStorage.setItem(key, JSON.stringify({ ...stored, expires: Date.now() - 1 }));
    }
    act(() => useRechargeStore.getState().close());
    hook.setBalance(100_000_000);
    assert.equal(topUp.read(), undefined);
    assert.equal(feed.sent.length, 0);
    assert.equal(!!hook.result.current.request, change !== "dismiss");
    if (change === "revision" || change === "price")
      assert.equal(hook.result.current.problem, "changed");
  });
}

test("a 402 refreshes the balance, closing recharge refreshes again and the intent starts once", async () => {
  const feed = rechargeFeed();
  feed.list.proposal = request();
  const approve = feed.approve;
  let rejected = false;
  feed.approve = async (input) => {
    if (rejected) return approve(input);
    rejected = true;
    throw new ApiError("Not enough", undefined, undefined, 402);
  };
  const hook = setup({}, feed);
  const key = ["user", "me", feed.ownerId];
  hook.queryClient.setQueryData(key, {});
  await act(async () => {
    await hook.result.current.approve();
  });
  assert.equal(hook.result.current.problem, "balance");
  assert.equal(hook.result.current.held, false);
  assert.equal(hook.queryClient.getQueryState(key)?.isInvalidated, true);
  hook.queryClient.setQueryData(key, {});
  hook.setBalance(0);
  act(() => hook.result.current.recharge());
  act(() => useRechargeStore.getState().close());
  assert.equal(hook.queryClient.getQueryState(key)?.isInvalidated, true);
  assert.equal(feed.sent.length, 0);
  hook.setBalance(100_000_000);
  await waitFor(() => assert.equal(feed.sent.length, 1));
  hook.rerender();
  assert.equal(feed.sent.length, 1);
});

test("a held approval is replayed as it was even when the plan can no longer be priced", async () => {
  const sent: FlowApproval[] = [];
  const answers: Array<() => boolean> = [
    () => {
      throw new Error("offline");
    },
    () => {
      throw new ApiError("Slow down", "RATE_LIMITED", undefined, 429);
    },
    () => {
      throw new ApiError("Changed", "FLOW_CHANGED", undefined, 409);
    },
  ];
  const feed = {
    projectId,
    list: { enabled: true, revision: 0, runs: [] },
    refresh: async () => {},
    approve: async (input: FlowApproval) => {
      sent.push(structuredClone(input));
      return answers[sent.length - 1]();
    },
  };
  const { result, document, rerender } = setup({}, feed);
  act(() => void result.current.submit(request()));
  await act(async () => result.current.approve());
  assert.equal(result.current.held, true);
  document.nodes.splice(0);
  document.edges.splice(0);
  feed.list = { ...feed.list, enabled: false, revision: 99 };
  rerender();
  await act(async () => result.current.approve());
  assert.equal(result.current.held, true, "a refused retry says nothing about the first one");
  assert.equal(result.current.problem, "unconfirmed");
  await act(async () => result.current.approve());
  assert.equal(sent.length, 3);
  assert.deepEqual(sent[0], sent[2]);
  assert.equal(result.current.held, false);
  assert.equal(result.current.problem, "changed");
  assert.equal(result.current.occupied(), false);
});
