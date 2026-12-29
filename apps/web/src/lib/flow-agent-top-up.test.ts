import assert from "node:assert/strict";
import test, { after } from "node:test";
import { flowProposalKey, type RequestFlowRunAction } from "@repo/shared";
import { installDomTestGlobals } from "./dom-test-setup";
import { flowTopUp } from "./flow-agent-top-up";

const dom = installDomTestGlobals();
after(() => dom.restore());

test("a top-up can only be claimed once by its owner, project and proposal within one hour", (t) => {
  t.mock.timers.enable({ apis: ["Date"], now: 1000 });
  const projectId = crypto.randomUUID();
  const action: RequestFlowRunAction = {
    _type: "request_flow_run",
    projectId,
    runId: crypto.randomUUID(),
    toolCallId: "call",
    nodeIds: ["a"],
    expectedRevisions: {},
    regenerate: false,
  };
  const intent = { action, total: 1000, server: true, snapshot: "a" };
  const store = flowTopUp("owner", projectId);
  store.remember(intent);
  assert.equal(flowTopUp("someone", projectId).read(), undefined);
  assert.equal(flowTopUp("owner", crypto.randomUUID()).read(), undefined);
  assert.equal(store.clear("another"), false);
  assert.equal(flowTopUp("owner", projectId).read()?.total, 1000);
  assert.equal(store.clear(flowProposalKey(action)), true);
  assert.equal(store.clear(flowProposalKey(action)), false);
  store.remember(intent);
  t.mock.timers.tick(3600000);
  assert.equal(store.read(), undefined);
});
