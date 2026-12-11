import assert from "node:assert/strict";
import test from "node:test";
import { installDomTestGlobals } from "@/lib/dom-test-setup";

installDomTestGlobals();
const { createElement } = await import("react");
const { renderToStaticMarkup } = await import("react-dom/server");
const { createInstance } = await import("i18next");
const { I18nextProvider, initReactI18next } = await import("react-i18next");
const { AgentBalanceBlock, isBalanceBlockedRun } = await import("./agent-balance-block");

// An isolated instance without Suspense: the shared app instance may still be loading namespaces.
const i18n = createInstance();
await i18n.use(initReactI18next).init({
  lng: "en",
  fallbackLng: "en",
  ns: ["canvas"],
  defaultNS: "canvas",
  resources: { en: { canvas: {} } },
  react: { useSuspense: false },
});

test("only a blocked run with a balance reason is a balance block", () => {
  const reason = { code: "INSUFFICIENT_BALANCE" as const, requiredMicroUsd: 2, balanceMicroUsd: 1 };
  assert.equal(isBalanceBlockedRun({ status: "blocked", reason }), true);
  assert.equal(isBalanceBlockedRun({ status: "blocked" }), false);
  assert.equal(isBalanceBlockedRun({ status: "failed", reason }), false);
  assert.equal(isBalanceBlockedRun(undefined), false);
});

test("the balance block offers one add-balance action", () => {
  const html = renderToStaticMarkup(
    createElement(I18nextProvider, { i18n }, createElement(AgentBalanceBlock)),
  );
  assert.match(html, /data-agent-balance-block/);
  assert.equal(html.match(/<button/g)?.length, 1);
  assert.match(html, /chat\.actionFailure\.recharge/);
});
