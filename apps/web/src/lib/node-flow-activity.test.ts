import assert from "node:assert/strict";
import test from "node:test";
import type { FlowRunView } from "@repo/shared";
import { getNodeFlowActivity } from "./node-flow-activity";

const run = (
  status: FlowRunView["status"],
  phases: Record<string, FlowRunView["steps"][number]["phase"]>,
) =>
  ({
    status,
    steps: Object.entries(phases).map(([nodeId, phase]) => ({ nodeId, phase })),
  }) as unknown as FlowRunView;
const idle = { uploadingNodeId: undefined, submittingNodeIds: [], serverRuns: [] };

test("a node reports the work the canvas itself knows about", () => {
  assert.equal(getNodeFlowActivity("a", idle), null);
  assert.equal(getNodeFlowActivity("a", { ...idle, uploadingNodeId: "a" }), "uploading");
  assert.equal(getNodeFlowActivity("b", { ...idle, uploadingNodeId: "a" }), null);
  assert.equal(getNodeFlowActivity("a", { ...idle, submittingNodeIds: new Set(["a"]) }), "running");
});

test("server steps read as queued until admitted, and settled steps or runs are quiet", () => {
  const serverRuns = [
    run("active", { wait: "waiting", next: "prepared", now: "admitted", done: "succeeded" }),
    run("completed", { old: "admitted" }),
  ];
  const activity = (id: string) => getNodeFlowActivity(id, { ...idle, serverRuns });
  assert.deepEqual(["wait", "next", "now", "done", "old"].map(activity), [
    "queued",
    "queued",
    "running",
    null,
    null,
  ]);
});

test("a failed step, its followers and a node the user changed are told apart", () => {
  const serverRuns = [run("active", { bad: "failed", next: "blocked", now: "admitted" })];
  const work = { ...idle, serverRuns };
  assert.equal(getNodeFlowActivity("bad", work), "failed");
  assert.equal(getNodeFlowActivity("next", work), "notStarted");
  const changedNodeIds = new Set(["bad", "now"]);
  assert.equal(getNodeFlowActivity("bad", { ...work, changedNodeIds }), null);
  assert.equal(getNodeFlowActivity("now", { ...work, changedNodeIds }), "running");
});
