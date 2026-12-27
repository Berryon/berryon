import assert from "node:assert/strict";
import test, { after, afterEach } from "node:test";
import { createNodeFlowDocument, type RequestFlowRunAction } from "@repo/shared";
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
afterEach(cleanup);
after(() => dom.restore());

const projectId = "11111111-1111-4111-8111-111111111111";

function setup(outcomes: Record<string, "succeeded" | "failed" | "blocked"> = {}) {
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
    () => useFlowAgentRun({ flow: flow as never, availableMicroUsd: 100_000_000 }),
    {
      wrapper: ({ children }) => (
        <QueryClientProvider client={queryClient}>
          <I18nextProvider i18n={i18n}>{children}</I18nextProvider>
        </QueryClientProvider>
      ),
    },
  );
  return { ...hook, paid };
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

test("an automatic budget is reduced by the price and never exceeded", async () => {
  const { result, paid } = setup();
  let price = 0;
  act(() => {
    const quote = result.current.submit(request());
    price = "receipt" in quote ? quote.receipt.totalMicroUsd! : 0;
    result.current.dismiss();
  });
  act(() => result.current.setAutoBudgetMicroUsd(price + 1));
  act(() => {
    const first = result.current.submit(request({ toolCallId: "first" }));
    assert.equal("receipt" in first && first.receipt.state, "started");
    const second = result.current.submit(request({ toolCallId: "second" }));
    assert.match("error" in second ? second.error : "", /still running/);
  });
  assert.equal(result.current.autoBudgetMicroUsd, 1);
  await waitFor(() => assert.equal(result.current.running, false));
  assert.equal(paid.length, 2);
  act(() => {
    const next = result.current.submit(request({ toolCallId: "next", regenerate: true }));
    assert.equal("receipt" in next && next.receipt.state, "awaiting_approval");
  });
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
