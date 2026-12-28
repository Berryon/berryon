import assert from "node:assert/strict";
import test, { after, afterEach } from "node:test";
import { installDomTestGlobals } from "@/lib/dom-test-setup";
import type { FlowAgentRunController } from "@/pages/node-flow/use-flow-agent-run";

const dom = installDomTestGlobals();
const { cleanup, fireEvent, render } = await import("@testing-library/react");
const { I18nextProvider } = await import("react-i18next");
const i18n = (await import("i18next")).createInstance();
const { nodeFlow } = await import("@/locales/en/node-flow");
const { FlowAgentRunCard } = await import("./flow-agent-run-card");
await i18n.init({ lng: "en", defaultNS: "nodeFlow", resources: { en: { nodeFlow } } });
afterEach(cleanup);
after(() => dom.restore());

function card(overrides: Record<string, unknown> = {}, view: Record<string, unknown> = {}) {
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
    ...overrides,
  } as unknown as FlowAgentRunController;
  const result = render(
    <I18nextProvider i18n={i18n}>
      <FlowAgentRunCard run={run} disabled={false} onContinue={(id) => calls.push(id)} />
    </I18nextProvider>,
  );
  return { ...result, calls };
}

test("the approve button carries the exact price", () => {
  const { getByRole, calls } = card();
  fireEvent.click(getByRole("button", { name: "Generate $0.120" }));
  assert.deepEqual(calls, ["approve"]);
});

test("an unpriced or blocked request cannot be approved", () => {
  for (const plan of [
    { canRun: true, totalMicroUsd: null, steps: [] },
    { canRun: false, totalMicroUsd: 1, steps: [] },
  ]) {
    const { getByRole, unmount } = card({ plan });
    const button = getByRole("button", { name: /^Generate/ }) as HTMLButtonElement;
    assert.equal(button.disabled, true);
    unmount();
  }
});

test("a running request offers Stop only, a failed one offers Retry", () => {
  const running = card({ running: true }, { phase: "running", activeNodeIds: ["a"] });
  assert.equal(running.queryByRole("button", { name: /Generate/ }), null);
  fireEvent.click(running.getByRole("button", { name: "Stop run" }));
  assert.deepEqual(running.calls, ["cancel"]);
  running.unmount();
  const failed = card({}, { phase: "failed", failedNodeIds: ["a"] });
  fireEvent.click(failed.getByRole("button", { name: "Retry failed steps" }));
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
  assert.equal(clean.queryByRole("button"), null);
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
  assert.equal(consumed.queryByRole("button"), null);
  consumed.unmount();
  for (const [reason, copy] of [
    ["FLOW_CHANGED", /inputs changed/],
    ["INSUFFICIENT_BALANCE", /Not enough balance/],
  ] as const) {
    const review = show({ status: "review", reason });
    assert.ok(review.getByText(copy));
    assert.equal(review.queryByRole("button"), null);
    review.unmount();
  }
  const active = show({ status: "active" });
  assert.ok(active.getByRole("button", { name: "Stop run" }));
});
