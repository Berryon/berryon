import assert from "node:assert/strict";
import test, { after, afterEach } from "node:test";
import {
  createNodeFlowDocument,
  type FlowAgentRunReport,
  type RequestFlowMediaAction,
} from "@repo/shared";
import { installDomTestGlobals } from "@/lib/dom-test-setup";
import { createNodeFlowNode } from "@/lib/node-flow";
import { getFlowAgentNodeRevision } from "@/lib/node-flow-agent-graph";
import type { NodeFlowRunApproval } from "./use-node-flow";

const dom = installDomTestGlobals();
const { act, renderHook, cleanup, waitFor } = await import("@testing-library/react");
const { useFlowAgentMedia } = await import("./use-flow-agent-media");
const { I18nextProvider } = await import("react-i18next");
const i18n = (await import("i18next")).createInstance();
await i18n.init({ lng: "en", resources: {} });
const { flowTopUp } = await import("@/lib/flow-agent-top-up");
const { useRechargeStore } = await import("@/stores/use-recharge-store");
const original = globalThis.fetch;
afterEach(() => {
  cleanup();
  useRechargeStore.getState().close();
  window.sessionStorage.clear();
  globalThis.fetch = original;
});
after(() => dom.restore());
function setup(
  automatic = false,
  fail = false,
  availableMicroUsd = 500000,
  projectId: string = crypto.randomUUID(),
) {
  const doc = createNodeFlowDocument();
  const topUp = flowTopUp("owner", projectId);
  const reports: FlowAgentRunReport[] = [];
  const paid: number[] = [];
  let price = 120000;
  for (const id of ["a", "b"])
    doc.nodes.push(
      createNodeFlowNode(
        "video",
        { x: 0, y: 0 },
        { id, title: id, media: { id, url: `https://cdn.berryon.ai/${id}.mp4` } },
      ),
    );
  globalThis.fetch = async (input, init) => {
    const req = new Request(input, init);
    const body = (await req.json()) as { videoUrl: string };
    const source = {
      videoUrl: body.videoUrl,
      inputDuration: 3,
      inputWidth: 640,
      inputHeight: 480,
      frames: 72,
    };
    return Response.json({
      success: true,
      data: {
        source,
        choices: [
          {
            input: {
              ...source,
              projectId,
              model: "happywan",
              tool: "extend",
              resolution: "720p",
              seconds: 5,
              prompt: "Continue.",
            },
            approvedMicroUsd: price,
          },
        ],
      },
    });
  };
  const action: RequestFlowMediaAction = {
    projectId,
    runId: projectId,
    _type: "request_flow_media",
    toolCallId: "call",
    expectedRevisions: Object.fromEntries(
      doc.nodes.map((n) => [n.id, getFlowAgentNodeRevision(n)]),
    ),
    edits: doc.nodes.map((n) => ({ nodeId: n.id, operation: "extend", seconds: 5 })),
  };
  const flow = {
    document: doc,
    readDocument: () => doc,
    run: async (nodeId: string, approval: NodeFlowRunApproval) => {
      assert.equal(approval.check?.(), null);
      paid.push(approval.approvedMicroUsd!);
      const failed = fail && paid.length === 2;
      doc.runs.push({
        nodeId,
        id: nodeId,
        status: failed ? "failed" : "succeeded",
        error: failed ? "provider busy" : null,
        results: failed ? [] : [{ url: "https://cdn.berryon.ai/out.mp4" }],
      } as never);
      return { status: "submitted", runId: nodeId };
    },
  };
  const hook = renderHook(
    () =>
      useFlowAgentMedia({
        flow: flow as never,
        billingEnabled: true,
        mode: automatic ? "automatic" : "manual",
        availableMicroUsd,
        topUp,
        canResume: !useRechargeStore.getState().isOpen,
        onReport: (r) => reports.push(r),
      }),
    { wrapper: ({ children }) => <I18nextProvider i18n={i18n}>{children}</I18nextProvider> },
  );
  return {
    ...hook,
    paid,
    action,
    reports,
    doc,
    changePrice: () => {
      price += 1;
    },
  };
}
test("refreshes the full price and charges once per item under double approval", async () => {
  const { result, action, paid, reports, changePrice } = setup();
  await act(async () => {
    await result.current.submit(action);
  });
  assert.equal(result.current.batch?.totalMicroUsd, 240000);
  changePrice();
  await act(async () => {
    await result.current.approve();
  });
  assert.equal(result.current.batch?.phase, "changed");
  assert.deepEqual(paid, []);
  await act(async () => {
    await Promise.all([result.current.approve(), result.current.approve()]);
  });
  assert.deepEqual(paid, [120001, 120001]);
  assert.equal(result.current.batch, null);
  assert.equal(reports.length, 0);
});
test("automatic mode pays for the edits once, reports only requested continuation or failure", async () => {
  for (const fail of [true, false]) {
    const { result, action, paid, reports, unmount } = setup(true, fail);
    if (!fail) action.followUp = "Compare both clips";
    await act(async () => {
      await result.current.submit(action);
    });
    await waitFor(() => assert.equal(reports.length, 1));
    assert.deepEqual(paid, [120000, 120000]);
    assert.equal(reports[0]?.followUp, action.followUp);
    assert.deepEqual(
      reports[0]?.nodes.map((r) => r.result),
      ["succeeded", fail ? "failed" : "succeeded"],
    );
    if (fail) assert.equal(reports[0]?.nodes[1]?.error, "provider busy");
    assert.ok("error" in (await result.current.submit(action)));
    unmount();
  }
});
test("swapping media before approval blocks submission", async () => {
  const { result, action, paid, doc } = setup();
  await act(async () => {
    await result.current.submit(action);
  });
  doc.nodes[0]!.media!.url = "https://cdn.berryon.ai/swapped.mp4";
  await act(async () => {
    await result.current.approve();
  });
  assert.equal(result.current.batch?.phase, "blocked");
  assert.deepEqual(paid, []);
});

test("a stopped turn cannot start an edit while a video is being priced", async () => {
  const { result, action, paid } = setup(true);
  const response = await result.current.submit(action, () => false);
  assert.ok("error" in response);
  assert.deepEqual(paid, []);
  assert.equal(result.current.batch, null);
});

test("an unaffordable automatic edit waits for top-up and rechecks prices on return", async () => {
  const first = setup(true, false, 0);
  await act(async () => {
    const response = await first.result.current.submit(first.action);
    assert.equal("receipt" in response && response.receipt.state, "awaiting_approval");
  });
  act(() => first.result.current.recharge());
  assert.deepEqual(first.paid, []);
  first.unmount();
  useRechargeStore.getState().close();
  const next = setup(false, false, 500000, first.action.projectId);
  await waitFor(() => assert.deepEqual(next.paid, [120000, 120000]));
  next.rerender();
  assert.equal(next.paid.length, 2);
});
