import assert from "node:assert/strict";
import test, { after, afterEach, beforeEach } from "node:test";
import { installDomTestGlobals } from "@/lib/dom-test-setup";
import type { NodeFlowRunLifecycle } from "@/lib/node-flow-run-lifecycle";

const dom = installDomTestGlobals();
const React = await import("react");
const { cleanup, render } = await import("@testing-library/react");
const { I18nextProvider } = await import("react-i18next");
const i18next = await import("i18next");
const { nodeFlow: nodeFlowEn } = await import("@/locales/en/node-flow");
const { nodeFlow: nodeFlowZh } = await import("@/locales/zh-CN/node-flow");
const { NodeFlowRunStatus } = await import("./node-flow-run-status");

const i18n = i18next.createInstance();
await i18n.init({
  lng: "en",
  fallbackLng: "en",
  defaultNS: "nodeFlow",
  resources: {
    en: { nodeFlow: nodeFlowEn },
    "zh-CN": { nodeFlow: nodeFlowZh },
  },
});

function lifecycle(overrides: Partial<NodeFlowRunLifecycle> = {}): NodeFlowRunLifecycle {
  return {
    run: null,
    kind: "queued",
    labelKey: "status.queued",
    active: true,
    canCancel: true,
    canRetry: false,
    requestedCount: 1,
    resultCount: 0,
    retainedCount: 0,
    partial: false,
    error: null,
    errorCode: null,
    ...overrides,
  };
}

function renderStatus(overrides: Partial<NodeFlowRunLifecycle> = {}) {
  return render(
    React.createElement(
      I18nextProvider,
      { i18n },
      React.createElement(NodeFlowRunStatus, { lifecycle: lifecycle(overrides) } as never),
    ),
  );
}

function statusChip(container: HTMLElement): HTMLElement {
  const chip = container.querySelector(".nf-node-status");
  assert.ok(chip);
  return chip as HTMLElement;
}

beforeEach(() => cleanup());
afterEach(() => cleanup());
after(() => dom.restore());

test("idle and succeeded lifecycles render no chip", () => {
  const idle = renderStatus({
    kind: "idle",
    labelKey: null,
    active: false,
    canCancel: false,
    requestedCount: 0,
  });
  assert.equal(idle.container.innerHTML, "");
  cleanup();
  const succeeded = renderStatus({
    kind: "succeeded",
    labelKey: null,
    active: false,
    canCancel: false,
    canRetry: true,
    requestedCount: 4,
    resultCount: 4,
    retainedCount: 4,
  });
  assert.equal(succeeded.container.innerHTML, "");
});

test("queued chip shows queue copy, run counts and an active shimmer", () => {
  const { container } = renderStatus({ kind: "queued", labelKey: "status.queued" });
  const chip = statusChip(container);
  assert.equal(chip.getAttribute("data-run-status"), "queued");
  assert.equal(chip.getAttribute("data-run-result-count"), "0");
  assert.equal(chip.getAttribute("data-run-requested-count"), "1");
  assert.equal(chip.getAttribute("aria-live"), "polite");
  assert.equal(chip.textContent, nodeFlowEn.status.queued);
  assert.ok(chip.querySelector(".text-shimmer"));
  assert.equal(chip.getAttribute("data-run-partial"), null);
  assert.equal(chip.getAttribute("data-run-cancel-requested"), null);
});

test("running chip keeps generating copy with the shimmer", () => {
  const { container } = renderStatus({ kind: "running", labelKey: "status.running" });
  const chip = statusChip(container);
  assert.equal(chip.getAttribute("data-run-status"), "running");
  assert.equal(chip.textContent, nodeFlowEn.status.running);
  assert.ok(chip.querySelector(".text-shimmer"));
});

test("unknown chip is calm because the client is waiting on recovery", () => {
  const { container } = renderStatus({
    kind: "unknown",
    labelKey: "status.unknown",
    canCancel: false,
    canRetry: true,
  });
  const chip = statusChip(container);
  assert.equal(chip.getAttribute("data-run-status"), "unknown");
  assert.equal(chip.textContent, nodeFlowEn.status.unknown);
  assert.equal(chip.querySelector(".text-shimmer"), null);
});

test("cancelling chip exposes the pending cancel and stops the shimmer", () => {
  const { container } = renderStatus({
    kind: "cancelling",
    labelKey: "status.cancelling",
    canCancel: false,
  });
  const chip = statusChip(container);
  assert.equal(chip.getAttribute("data-run-status"), "cancelling");
  assert.equal(chip.getAttribute("data-run-cancel-requested"), "true");
  assert.equal(chip.textContent, nodeFlowEn.status.cancelling);
  assert.equal(chip.querySelector(".text-shimmer"), null);
});

test("failed chip shows failure copy and resolves localized tooltip from errorCode without leaking raw error", async () => {
  await i18n.changeLanguage("en");
  const { container, rerender } = renderStatus({
    kind: "failed",
    labelKey: "status.failed",
    active: false,
    canCancel: false,
    canRetry: true,
    error: "仅收输入费 raw APIMart upstream trace",
    errorCode: "PROVIDER_CONTENT_POLICY",
  });
  const chip = statusChip(container);
  assert.equal(chip.getAttribute("data-run-status"), "failed");
  assert.equal(chip.textContent, nodeFlowEn.status.failed);
  assert.equal(chip.getAttribute("title"), nodeFlowEn.errors.contentPolicy);
  assert.doesNotMatch(chip.getAttribute("title") ?? "", /仅收输入费/);
  assert.equal(chip.querySelector(".text-shimmer"), null);

  await i18n.changeLanguage("zh-CN");
  rerender(
    React.createElement(
      I18nextProvider,
      { i18n },
      React.createElement(NodeFlowRunStatus, {
        lifecycle: lifecycle({
          kind: "failed",
          labelKey: "status.failed",
          active: false,
          canCancel: false,
          canRetry: true,
          error: "raw provider detail",
          errorCode: "provider_rejected",
        }),
      }),
    ),
  );
  assert.equal(statusChip(container).getAttribute("title"), nodeFlowZh.errors.failed);
  await i18n.changeLanguage("en");
});

test("an empty-result failure stays retryable in the chip", () => {
  const { container } = renderStatus({
    kind: "failed",
    labelKey: "status.emptyResult",
    active: false,
    canCancel: false,
    canRetry: true,
    requestedCount: 4,
    resultCount: 0,
  });
  const chip = statusChip(container);
  assert.equal(chip.getAttribute("data-run-status"), "failed");
  assert.equal(chip.textContent, nodeFlowEn.status.emptyResult);
  assert.equal(chip.getAttribute("data-run-result-count"), "0");
});

test("partial chip adds the result count and partial marker", () => {
  const { container } = renderStatus({
    kind: "partial",
    labelKey: "status.partial",
    active: false,
    canCancel: false,
    canRetry: true,
    partial: true,
    requestedCount: 4,
    resultCount: 3,
    retainedCount: 3,
  });
  const chip = statusChip(container);
  assert.equal(chip.getAttribute("data-run-status"), "partial");
  assert.equal(chip.getAttribute("data-run-result-count"), "3");
  assert.equal(chip.getAttribute("data-run-requested-count"), "4");
  assert.equal(chip.getAttribute("data-run-partial"), "true");
  assert.equal(chip.querySelector(".nf-node-status-partial-count")?.textContent, "3/4");
  assert.match(chip.textContent ?? "", /Partially complete · 3\/4/);
  assert.equal(chip.querySelector(".text-shimmer"), null);
});

test("cancelled chip keeps the terminal copy without a shimmer", () => {
  const { container } = renderStatus({
    kind: "cancelled",
    labelKey: "status.cancelled",
    active: false,
    canCancel: false,
    canRetry: true,
  });
  const chip = statusChip(container);
  assert.equal(chip.getAttribute("data-run-status"), "cancelled");
  assert.equal(chip.textContent, nodeFlowEn.status.cancelled);
  assert.equal(chip.querySelector(".text-shimmer"), null);
});
