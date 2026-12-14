import assert from "node:assert/strict";
import test, { after } from "node:test";
import { installDomTestGlobals } from "@/lib/dom-test-setup";

const dom = installDomTestGlobals();
const React = await import("react");
const { cleanup, render } = await import("@testing-library/react");
const { I18nextProvider } = await import("react-i18next");
const i18next = await import("i18next");
const { nodeFlow: nodeFlowEn } = await import("@/locales/en/node-flow");
const { nodeFlow: nodeFlowZh } = await import("@/locales/zh-CN/node-flow");
const { NodeFlowGroupRunningBadge } = await import("./group-running-badge");

after(() => {
  cleanup();
  dom.restore();
});

async function makeI18n(lng: "en" | "zh-CN") {
  const i18n = i18next.createInstance();
  await i18n.init({
    lng,
    fallbackLng: "en",
    defaultNS: "nodeFlow",
    resources: { en: { nodeFlow: nodeFlowEn }, "zh-CN": { nodeFlow: nodeFlowZh } },
  });
  return i18n;
}

test("shows the group's own progress, and nothing for a group that is not running", async () => {
  const i18n = await makeI18n("en");
  const view = render(
    React.createElement(
      I18nextProvider,
      { i18n },
      React.createElement(NodeFlowGroupRunningBadge, { progress: { done: 3, total: 12 } }),
    ),
  );
  assert.equal(view.getByRole("status").textContent, "Running 3/12");
  view.unmount();
  const idle = render(
    React.createElement(
      I18nextProvider,
      { i18n },
      React.createElement(NodeFlowGroupRunningBadge, {}),
    ),
  );
  assert.equal(idle.queryByRole("status"), null);
  idle.unmount();
});

test("is localized in zh-CN", async () => {
  const i18n = await makeI18n("zh-CN");
  const view = render(
    React.createElement(
      I18nextProvider,
      { i18n },
      React.createElement(NodeFlowGroupRunningBadge, { progress: { done: 0, total: 4 } }),
    ),
  );
  assert.equal(view.getByRole("status").textContent, "运行中 0/4");
  view.unmount();
});
