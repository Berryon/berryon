import assert from "node:assert/strict";
import test, { after, afterEach } from "node:test";
import { createNodeFlowDocument, type NodeFlowDocument } from "@repo/shared";
import { installDomTestGlobals } from "@/lib/dom-test-setup";
import type { FlowAgentRunController } from "@/pages/node-flow/use-flow-agent-run";

const dom = installDomTestGlobals();
const { cleanup, fireEvent, render } = await import("@testing-library/react");
const { I18nextProvider } = await import("react-i18next");
const i18n = (await import("i18next")).createInstance();
const { nodeFlow } = await import("@/locales/en/node-flow");
const { canvas } = await import("@/locales/en/canvas");
const { createNodeFlowNode } = await import("@/lib/node-flow");
const { FlowAgentRunCard } = await import("./flow-agent-run-card");
await i18n.init({ lng: "en", defaultNS: "nodeFlow", resources: { en: { nodeFlow, canvas } } });
afterEach(cleanup);
after(() => dom.restore());

function film(): NodeFlowDocument {
  const document = createNodeFlowDocument();
  document.nodes.push(
    createNodeFlowNode("image", { x: 0, y: 0 }, { id: "a", title: "Shot 1" }),
    createNodeFlowNode("video", { x: 400, y: 0 }, { id: "b", title: "Clip 1" }),
  );
  return document;
}

function card(
  overrides: Record<string, unknown> = {},
  view: Record<string, unknown> = {},
  props: { working?: boolean; disabled?: boolean } = {},
) {
  const calls: string[] = [];
  const run = {
    request: { id: "r", title: "", nodeIds: ["a"] },
    plan: {
      canRun: true,
      totalMicroUsd: 120_000,
      steps: [
        { nodeId: "a", title: "Shot 1", type: "image", microUsd: 120_000, runStatus: "idle" },
      ],
    },
    view: {
      phase: "idle",
      activeNodeIds: [],
      blockedNodeIds: [],
      failedNodeIds: [],
      completedCount: 0,
      totalCount: 1,
      confirmedTotalMicroUsd: null,
      ...view,
    },
    running: false,
    billingEnabled: true,
    approve: () => calls.push("approve"),
    retry: () => calls.push("retry"),
    cancel: () => calls.push("cancel"),
    dismiss: () => calls.push("dismiss"),
    stop: () => calls.push("stop"),
    recharge: () => calls.push("recharge"),
    ...overrides,
  } as unknown as FlowAgentRunController;
  const result = render(
    <I18nextProvider i18n={i18n}>
      <FlowAgentRunCard
        run={run}
        document={film()}
        disabled={false}
        onContinue={(id) => calls.push(id)}
        onLocate={(id) => calls.push(`locate:${id}`)}
        {...props}
      />
    </I18nextProvider>,
  );
  return { ...result, calls };
}

test("the approve button carries the exact price", () => {
  const { getByRole, calls } = card();
  fireEvent.click(getByRole("button", { name: "Generate $0.120" }));
  assert.deepEqual(calls, ["approve"]);
});

test("an approve button is only ever shown when it can be pressed", () => {
  const plan = {
    canRun: true,
    totalMicroUsd: 120_000,
    steps: [{ nodeId: "a", title: "Shot 1", microUsd: 120_000, runStatus: "idle" }],
  };
  for (const [overrides, props] of [
    [{ plan: { ...plan, totalMicroUsd: null } }, {}],
    [{ plan: { ...plan, canRun: false } }, {}],
    [{ waiting: true }, {}],
    [{ starting: true }, {}],
    [{}, { working: true }],
    [{}, { disabled: true }],
  ] as const) {
    const { queryByRole, unmount } = card(overrides, {}, props);
    assert.equal(queryByRole("button", { name: /^Generate/ }), null);
    unmount();
  }
});

test("a request the balance cannot cover offers a top-up instead of a dead end", () => {
  const { getByRole, getByText, queryByRole, calls } = card({
    availableMicroUsd: 1000,
    plan: { canRun: false, totalMicroUsd: 1001, steps: [], reasons: ["insufficientBalance"] },
  });
  assert.ok(getByText("$0.001 short"));
  assert.ok(getByText("Starts automatically after top-up"));
  assert.equal(queryByRole("button", { name: /^Generate/ }), null);
  fireEvent.click(getByRole("button", { name: "Top up and continue" }));
  assert.deepEqual(calls, ["recharge"]);
});

test("the card lists the work by step and every item finds its node", () => {
  const steps = ["b", "a"].map((nodeId) => ({ nodeId, title: "", microUsd: 1, runStatus: "idle" }));
  const { getAllByRole, getByRole, calls } = card({
    plan: { canRun: true, totalMicroUsd: 2, steps },
  });
  assert.deepEqual(
    getAllByRole("listitem").map((item) => item.querySelector("p")?.textContent),
    ["Images", "Videos"],
  );
  fireEvent.click(getByRole("button", { name: /^Clip 1/ }));
  assert.deepEqual(calls, ["locate:b"]);
});

test("a running request offers Stop only, a failed one offers Retry", () => {
  const running = card({ running: true }, { phase: "running", activeNodeIds: ["a"] });
  assert.equal(running.queryByRole("button", { name: /Generate/ }), null);
  fireEvent.click(running.getByRole("button", { name: "Stop run" }));
  assert.deepEqual(running.calls, ["cancel"]);
  running.unmount();
  const failed = card({}, { phase: "failed", failedNodeIds: ["a"] });
  fireEvent.click(failed.getByRole("button", { name: "Retry" }));
  assert.deepEqual(failed.calls, ["retry"]);
});

test("server history restores progress, review reasons and a single explicit continuation", () => {
  const item = {
    id: "server",
    agent: { titles: { a: "Shot 1" }, continued: false },
    steps: [{ phase: "succeeded", nodeId: "a" }],
  };
  const show = (fields: Record<string, unknown>) =>
    card({ request: null, serverRuns: [{ ...item, ...fields }] });
  const clean = show({ status: "completed" });
  assert.equal(clean.container.textContent, "");
  clean.unmount();
  const next = show({
    status: "completed",
    agent: { ...item.agent, followUp: "Inspect the frame" },
  });
  assert.deepEqual(next.calls, []);
  fireEvent.click(next.getByRole("button", { name: "Continue" }));
  assert.deepEqual(next.calls, ["server"]);
  next.unmount();
  const consumed = show({ status: "failed", agent: { ...item.agent, continued: true } });
  assert.equal(consumed.container.textContent, "");
  consumed.unmount();
  for (const [reason, copy] of [
    ["FLOW_CHANGED", /inputs changed/],
    ["INSUFFICIENT_BALANCE", /Not enough balance/],
  ] as const) {
    const review = show({ status: "review", reason });
    assert.ok(review.getByText(copy));
    assert.equal(review.queryByRole("button", { name: /Continue|Retry|Generate/ }), null);
    review.unmount();
  }
  const active = show({ status: "active" });
  assert.ok(active.getByRole("button", { name: "Stop run" }));
});

test("paused runs show finished media, the unpaid shortfall and Stop, then return to the approved price", () => {
  const item = {
    id: "server",
    status: "active",
    total: 310000,
    remainingMicroUsd: 220001,
    agent: { titles: { a: "Shot 1", b: "Clip 1" } },
    steps: [
      {
        nodeId: "a",
        phase: "succeeded",
        receipt: { results: [{ url: "https://cdn.berryon.ai/a.png" }] },
      },
      { nodeId: "b", phase: "prepared" },
    ],
  };
  const paused = card({
    request: null,
    availableMicroUsd: 11000,
    serverRuns: [{ ...item, reason: "INSUFFICIENT_BALANCE" }],
  });
  assert.ok(paused.getByText("$0.21 short"));
  assert.ok(paused.getByText(/1\/2 complete/));
  assert.ok(paused.getByRole("button", { name: "Top up and continue" }));
  fireEvent.click(paused.getByRole("button", { name: /Shot 1/ }));
  fireEvent.click(paused.getByRole("button", { name: "Stop run" }));
  assert.deepEqual(paused.calls, ["locate:a", "stop"]);
  paused.unmount();
  const active = card({ request: null, serverRuns: [item] });
  assert.ok(active.getByText("Generating 1/2 · $0.31 total"));
  assert.ok(active.getByRole("button", { name: "Stop run" }));
  active.unmount();
  const local = card({ running: true }, { phase: "running", confirmedTotalMicroUsd: 310000 });
  assert.ok(local.getByText("Generating 0/1 · $0.31 total"));
});

test("a stale balance during a 402 never displays a zero or negative shortfall", () => {
  const blocked = card({ problem: "balance", availableMicroUsd: 200000 });
  assert.ok(blocked.getByRole("button", { name: "Top up and continue" }));
  assert.doesNotMatch(blocked.container.textContent ?? "", /\$/);
});

test("a held approval can always be sent again, whatever happened to the plan", () => {
  const plan = { canRun: false, totalMicroUsd: null, steps: [], reasons: ["empty"] };
  const held = card({ held: true, waiting: true, problem: "unconfirmed", plan });
  fireEvent.click(held.getByRole("button", { name: "Retry" }));
  assert.deepEqual(held.calls, ["approve"]);
  assert.equal(held.queryByRole("button", { name: "Not now" }), null);
});
