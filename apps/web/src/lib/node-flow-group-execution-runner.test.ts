import assert from "node:assert/strict";
import test from "node:test";
import type {
  NodeFlowGroupExecutionPlan,
  NodeFlowGroupExecutionRunStatus,
  NodeFlowGroupExecutionStep,
} from "./node-flow-group-execution.ts";
import {
  type NodeFlowGroupExecutionRunnerDeps,
  retryNodeFlowGroupExecutionStep,
  runNodeFlowGroupExecution,
} from "./node-flow-group-execution-runner.ts";

function makePlan(
  nodeIds: string[],
  types: Record<string, NodeFlowGroupExecutionStep["type"]> = {},
): NodeFlowGroupExecutionPlan {
  return {
    groupId: "group",
    title: "Group",
    steps: nodeIds.map((nodeId) => ({
      nodeId,
      title: `Node ${nodeId}`,
      type: types[nodeId] ?? "image",
      microUsd: 8,
      runStatus: "idle",
    })),
    totalMicroUsd: nodeIds.length * 8,
    reasons: [],
    canRun: true,
  };
}

/**
 * Fake run world: `statuses` is the current status per node, `script` a per-node queue that the
 * poller consumes after `run()`. No timers, no network: sleeps advance a virtual clock.
 */
class GroupRunWorld {
  statuses = new Map<string, NodeFlowGroupExecutionRunStatus>();
  script = new Map<string, NodeFlowGroupExecutionRunStatus[]>();
  started = new Set<string>();
  runs: string[] = [];
  steps: string[] = [];
  sleeps: number[] = [];
  clock = 0;
  cancelled = false;
  runError: string | null = null;
  afterRun: NodeFlowGroupExecutionRunStatus = "active";

  deps(
    overrides: Partial<NodeFlowGroupExecutionRunnerDeps> = {},
  ): NodeFlowGroupExecutionRunnerDeps {
    return {
      run: async (nodeId) => {
        if (this.runError) throw new Error(this.runError);
        this.runs.push(nodeId);
        this.started.add(nodeId);
        this.statuses.set(nodeId, this.afterRun);
      },
      getStatus: (nodeId) => {
        if (this.started.has(nodeId)) {
          const next = this.script.get(nodeId)?.shift();
          if (next) this.statuses.set(nodeId, next);
        }
        return this.statuses.get(nodeId) ?? "idle";
      },
      sleep: async (ms) => {
        this.sleeps.push(ms);
        this.clock += ms;
      },
      isCancelled: () => this.cancelled,
      onStep: (update) => this.steps.push(`${update.nodeId}:${update.result}`),
      now: () => this.clock,
      ...overrides,
    };
  }
}

test("runs pending steps in plan order and skips members that already succeeded", async () => {
  const world = new GroupRunWorld();
  world.statuses.set("a", "succeeded");
  world.script.set("b", ["active", "succeeded"]);
  world.script.set("c", ["active", "succeeded"]);
  const plan = makePlan(["a", "b", "c"]);
  const snapshot = structuredClone(plan);

  const result = await runNodeFlowGroupExecution(plan, world.deps());

  assert.equal(result.outcome, "completed");
  assert.deepEqual(world.runs, ["b", "c"]);
  assert.deepEqual(
    result.steps.map((step) => [step.nodeId, step.result]),
    [
      ["a", "skipped"],
      ["b", "succeeded"],
      ["c", "succeeded"],
    ],
  );
  assert.equal(result.failedNodeId, null);
  assert.equal(result.retryNodeId, null);
  assert.deepEqual(world.steps, ["a:skipped", "b:succeeded", "c:succeeded"]);
  // The runner is read-only over its plan.
  assert.deepEqual(plan, snapshot);
});

test("polls an active node until it succeeds with the default poll interval", async () => {
  const world = new GroupRunWorld();
  world.script.set("a", ["active", "active", "succeeded"]);

  const result = await runNodeFlowGroupExecution(makePlan(["a"]), world.deps());

  assert.equal(result.outcome, "completed");
  assert.equal(result.steps[0]?.result, "succeeded");
  assert.deepEqual(world.sleeps, [2_000, 2_000]);
});

test("completes without submitting when every member already succeeded", async () => {
  const world = new GroupRunWorld();
  world.statuses.set("a", "succeeded");
  world.statuses.set("b", "succeeded");

  const result = await runNodeFlowGroupExecution(makePlan(["a", "b"]), world.deps());

  assert.equal(result.outcome, "completed");
  assert.deepEqual(world.runs, []);
  assert.deepEqual(world.steps, ["a:skipped", "b:skipped"]);
});

test("stops at the first failed step and never starts later steps", async () => {
  const world = new GroupRunWorld();
  world.script.set("a", ["active", "succeeded"]);
  world.script.set("b", ["active", "failed"]);

  const result = await runNodeFlowGroupExecution(makePlan(["a", "b", "c"]), world.deps());

  assert.equal(result.outcome, "failed");
  assert.equal(result.failedNodeId, "b");
  assert.equal(result.retryNodeId, "b");
  assert.deepEqual(world.runs, ["a", "b"]);
  assert.deepEqual(
    result.steps.map((step) => [step.nodeId, step.result]),
    [
      ["a", "succeeded"],
      ["b", "failed"],
    ],
  );
  assert.equal(result.steps[1]?.error, "runFailed");
});

test("stops on an unknown submission instead of treating it as idle", async () => {
  const world = new GroupRunWorld();
  world.script.set("a", ["active", "succeeded"]);
  world.script.set("b", ["active", "unknown"]);

  const result = await runNodeFlowGroupExecution(makePlan(["a", "b", "c"]), world.deps());

  assert.equal(result.outcome, "failed");
  assert.equal(result.failedNodeId, "b");
  assert.equal(result.retryNodeId, "b");
  assert.equal(result.steps[1]?.result, "unknown");
  assert.deepEqual(world.runs, ["a", "b"]);
});

test("refuses to start members that are already running or unknown", async () => {
  for (const status of ["active", "unknown"] as const) {
    const world = new GroupRunWorld();
    world.statuses.set("a", status);

    const result = await runNodeFlowGroupExecution(makePlan(["a"]), world.deps());

    assert.equal(result.outcome, "failed");
    assert.deepEqual(world.runs, []);
    assert.equal(result.failedNodeId, "a");
    assert.equal(result.retryNodeId, "a");
    assert.equal(result.steps[0]?.runStatus, status);
    assert.equal(result.steps[0]?.error, status === "active" ? "nodeRunning" : "nodeUnknown");
  }
});

test("reports a submission that never leaves idle as a failed notStarted step", async () => {
  const world = new GroupRunWorld();
  world.afterRun = "idle";

  const result = await runNodeFlowGroupExecution(makePlan(["a"]), world.deps());

  assert.equal(result.outcome, "failed");
  assert.deepEqual(world.runs, ["a"]);
  assert.equal(result.steps[0]?.error, "notStarted");
  assert.deepEqual(world.sleeps, [2_000]);
});

test("times out an active node, stops the group and offers a single retry", async () => {
  const world = new GroupRunWorld();
  world.script.set("a", ["active", "active", "active", "active", "active"]);

  const result = await runNodeFlowGroupExecution(makePlan(["a", "b"]), world.deps(), {
    pollIntervalMs: 1_000,
    stepTimeoutMs: 2_500,
  });

  assert.equal(result.outcome, "timedOut");
  assert.equal(result.failedNodeId, "a");
  assert.equal(result.retryNodeId, "a");
  assert.equal(result.steps[0]?.result, "timedOut");
  assert.deepEqual(world.runs, ["a"]);
  assert.ok(world.sleeps.length >= 3);
});

test("fails with the thrown submission error", async () => {
  const world = new GroupRunWorld();
  world.runError = "missingPrompt";

  const result = await runNodeFlowGroupExecution(makePlan(["a"]), world.deps());

  assert.equal(result.outcome, "failed");
  assert.deepEqual(world.runs, []);
  assert.equal(result.steps[0]?.error, "missingPrompt");
  assert.equal(result.retryNodeId, "a");
});

test("never hands a non-media member to the paid run path", async () => {
  const world = new GroupRunWorld();

  const result = await runNodeFlowGroupExecution(
    makePlan(["text"], { text: "text" }),
    world.deps(),
  );

  assert.equal(result.outcome, "failed");
  assert.deepEqual(world.runs, []);
  assert.equal(result.steps[0]?.error, "unsupported");
});

test("cancels before the first step without submitting", async () => {
  const world = new GroupRunWorld();
  world.cancelled = true;

  const result = await runNodeFlowGroupExecution(makePlan(["a", "b"]), world.deps());

  assert.equal(result.outcome, "cancelled");
  assert.deepEqual(world.runs, []);
  assert.deepEqual(result.steps, []);
  assert.equal(result.failedNodeId, null);
});

test("cancels while polling an active node", async () => {
  const world = new GroupRunWorld();
  world.script.set("a", ["active", "active", "succeeded"]);
  const deps = world.deps({
    sleep: async (ms) => {
      world.sleeps.push(ms);
      world.clock += ms;
      world.cancelled = true;
    },
  });

  const result = await runNodeFlowGroupExecution(makePlan(["a", "b"]), deps);

  assert.equal(result.outcome, "cancelled");
  assert.deepEqual(world.runs, ["a"]);
  assert.equal(result.steps[0]?.result, "cancelled");
  assert.equal(result.retryNodeId, null);
});

test("treats a user cancellation that leaves the active status as cancelled", async () => {
  const world = new GroupRunWorld();
  world.script.set("a", ["active", "idle"]);
  const deps = world.deps({
    sleep: async (ms) => {
      world.sleeps.push(ms);
      world.clock += ms;
      world.cancelled = true;
    },
  });

  const result = await runNodeFlowGroupExecution(makePlan(["a"]), deps);

  assert.equal(result.outcome, "cancelled");
  assert.equal(result.failedNodeId, null);
  assert.equal(result.steps[0]?.result, "cancelled");
});

test("retries exactly one step and does not continue the group", async () => {
  const world = new GroupRunWorld();
  world.statuses.set("a", "failed");
  world.script.set("a", ["active", "succeeded"]);

  const result = await retryNodeFlowGroupExecutionStep(makePlan(["a", "b"]), "a", world.deps());

  assert.equal(result.outcome, "completed");
  assert.deepEqual(world.runs, ["a"]);
  assert.deepEqual(
    result.steps.map((step) => [step.nodeId, step.result]),
    [["a", "succeeded"]],
  );
});

test("an explicit retry may recover an unknown submission through the run path", async () => {
  const world = new GroupRunWorld();
  world.statuses.set("a", "unknown");
  world.script.set("a", ["active", "succeeded"]);

  const result = await retryNodeFlowGroupExecutionStep(makePlan(["a"]), "a", world.deps());

  assert.equal(result.outcome, "completed");
  assert.deepEqual(world.runs, ["a"]);
  assert.equal(result.steps[0]?.result, "succeeded");
});

test("a failed retry stops and keeps the same step retryable", async () => {
  const world = new GroupRunWorld();
  world.statuses.set("a", "failed");
  world.script.set("a", ["active", "failed"]);

  const result = await retryNodeFlowGroupExecutionStep(makePlan(["a", "b"]), "a", world.deps());

  assert.equal(result.outcome, "failed");
  assert.equal(result.failedNodeId, "a");
  assert.equal(result.retryNodeId, "a");
});

test("rejects a retry for a node that is not part of the plan", async () => {
  const world = new GroupRunWorld();
  await assert.rejects(
    retryNodeFlowGroupExecutionStep(makePlan(["a"]), "missing", world.deps()),
    /groupExecutionUnknownStep/,
  );
});

test("ignores the plan runStatus and follows the live status source", async () => {
  const world = new GroupRunWorld();
  // The plan snapshot said "idle", but the live document already shows success: skip, do not pay.
  world.statuses.set("a", "succeeded");
  const plan = makePlan(["a"]);

  const result = await runNodeFlowGroupExecution(plan, world.deps());

  assert.equal(result.outcome, "completed");
  assert.deepEqual(world.runs, []);
  assert.equal(result.steps[0]?.result, "skipped");
});
