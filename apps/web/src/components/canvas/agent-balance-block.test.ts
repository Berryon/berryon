import assert from "node:assert/strict";
import test from "node:test";
import { installDomTestGlobals } from "@/lib/dom-test-setup";

installDomTestGlobals();
const { createElement } = await import("react");
const { renderToStaticMarkup } = await import("react-dom/server");
const { AgentBalanceBlock, isBalanceBlockedRun } = await import("./agent-balance-block");

test("only a blocked run with a balance reason is a balance block", () => {
  const reason = { code: "INSUFFICIENT_BALANCE" as const, requiredMicroUsd: 2, balanceMicroUsd: 1 };
  assert.equal(isBalanceBlockedRun({ status: "blocked", reason }), true);
  assert.equal(isBalanceBlockedRun({ status: "blocked" }), false);
  assert.equal(isBalanceBlockedRun({ status: "failed", reason }), false);
  assert.equal(isBalanceBlockedRun(undefined), false);
});

test("the balance block offers one add-balance action", () => {
  const html = renderToStaticMarkup(createElement(AgentBalanceBlock));
  assert.match(html, /data-agent-balance-block/);
  assert.equal(html.match(/<button/g)?.length, 1);
  assert.match(html, /chat\.actionFailure\.recharge/);
});
