import assert from "node:assert/strict";
import test from "node:test";
import type {
  NodeFlowGroupExecutionPlan,
  NodeFlowGroupExecutionRunStatus,
  NodeFlowGroupExecutionStep,
} from "./node-flow-group-execution.ts";
import {
  createNodeFlowConcurrencyLimiter,
  NODE_FLOW_GROUP_EXECUTION_CONCURRENCY,
  type NodeFlowGroupExecutionRunnerDeps,
  runNodeFlowGroupExecution,
} from "./node-flow-group-execution-runner.ts";

/** By default the steps form a chain (each waits for the previous one); pass `deps` for a DAG. */
function makePlan(
  nodeIds: string[],
  types: Record<string, NodeFlowGroupExecutionStep["type"]> = {},
  deps?: Record<string, string[]>,
): NodeFlowGroupExecutionPlan {
  return {
    groupId: "group",
    title: "Group",
    steps: nodeIds.map((nodeId, index) => ({
      nodeId,
      title: `Node ${nodeId}`,
      type: types[nodeId] ?? "image",
      microUsd: 8,
      signature: null,
      sourceIds: [],
      pendingSourceIds: [],
      runStatus: "idle",
      upstreamNodeIds: deps
        ? (deps[nodeId] ?? [])
        : index > 0
          ? [nodeIds[index - 1] as string]
          : [],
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
        return { status: "submitted" };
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
      ["c", "blocked"],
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

test("a retry pass reruns every failed step and skips the completed ones", async () => {
  const world = new GroupRunWorld();
  world.statuses.set("a", "failed");
  world.statuses.set("b", "failed");
  world.statuses.set("c", "succeeded");
  world.script.set("a", ["active", "succeeded"]);
  world.script.set("b", ["active", "succeeded"]);

  const result = await runNodeFlowGroupExecution(makePlan(["a", "b", "c"], {}, {}), world.deps());

  assert.equal(result.outcome, "completed");
  assert.deepEqual([...world.runs].sort(), ["a", "b"]);
});

test("an unknown submission is recovered only for the node the user retried", async () => {
  const world = new GroupRunWorld();
  world.statuses.set("a", "unknown");
  world.statuses.set("b", "unknown");
  world.script.set("a", ["active", "succeeded"]);

  const result = await runNodeFlowGroupExecution(makePlan(["a", "b"], {}, {}), world.deps(), {
    recoverUnknownNodeIds: new Set(["a"]),
  });

  assert.deepEqual(world.runs, ["a"]);
  assert.equal(result.outcome, "failed");
  assert.deepEqual(result.failedNodeIds, ["b"]);
  assert.equal(result.steps.find((step) => step.nodeId === "a")?.result, "succeeded");
});

test("a step that fails again stays retryable and does not stop its siblings", async () => {
  const world = new GroupRunWorld();
  world.statuses.set("a", "failed");
  world.statuses.set("b", "failed");
  world.script.set("a", ["active", "failed"]);
  world.script.set("b", ["active", "succeeded"]);

  const result = await runNodeFlowGroupExecution(makePlan(["a", "b"], {}, {}), world.deps());

  assert.equal(result.outcome, "failed");
  assert.equal(result.retryNodeId, "a");
  assert.deepEqual([...world.runs].sort(), ["a", "b"]);
  assert.equal(result.steps.find((step) => step.nodeId === "b")?.result, "succeeded");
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

/**
 * Concurrency world: `run()` flips a node to "active" and the test settles it later, so the tests
 * can observe how many nodes are in flight at once. Sleeps yield to the event loop.
 */
class ConcurrentWorld {
  statuses = new Map<string, NodeFlowGroupExecutionRunStatus>();
  /** Terminal status a node reaches after `settleAfter` polls; defaults to "succeeded". */
  outcome = new Map<string, NodeFlowGroupExecutionRunStatus>();
  polls = new Map<string, number>();
  settleAfter = 2;
  started: string[] = [];
  inFlight = new Set<string>();
  maxInFlight = 0;
  cancelled = false;
  complete = new Set<string>();

  deps(): NodeFlowGroupExecutionRunnerDeps {
    return {
      run: async (nodeId) => {
        this.started.push(nodeId);
        this.inFlight.add(nodeId);
        this.maxInFlight = Math.max(this.maxInFlight, this.inFlight.size);
        this.statuses.set(nodeId, "active");
        return { status: "submitted" };
      },
      getStatus: (nodeId) => {
        if (this.statuses.get(nodeId) === "active") {
          const count = (this.polls.get(nodeId) ?? 0) + 1;
          this.polls.set(nodeId, count);
          if (count > this.settleAfter) {
            this.statuses.set(nodeId, this.outcome.get(nodeId) ?? "succeeded");
            this.inFlight.delete(nodeId);
          }
        }
        return this.statuses.get(nodeId) ?? "idle";
      },
      isComplete: (nodeId) =>
        this.complete.has(nodeId) ||
        (this.started.includes(nodeId) && this.statuses.get(nodeId) === "succeeded"),
      sleep: () => new Promise<void>((resolve) => setImmediate(resolve)),
      isCancelled: () => this.cancelled,
    };
  }
}

test("independent steps run in parallel but never above the concurrency cap", async () => {
  const world = new ConcurrentWorld();
  const ids = ["a", "b", "c", "d", "e", "f", "g"];
  const result = await runNodeFlowGroupExecution(makePlan(ids, {}, {}), world.deps(), {
    pollIntervalMs: 0,
    concurrency: 3,
  });
  assert.equal(result.outcome, "completed");
  assert.equal(world.maxInFlight, 3);
  assert.equal(world.started.length, ids.length);
});

test("the default cap is 4", async () => {
  const world = new ConcurrentWorld();
  const ids = ["a", "b", "c", "d", "e", "f", "g", "h"];
  await runNodeFlowGroupExecution(makePlan(ids, {}, {}), world.deps(), { pollIntervalMs: 0 });
  assert.equal(world.maxInFlight, NODE_FLOW_GROUP_EXECUTION_CONCURRENCY);
  assert.equal(NODE_FLOW_GROUP_EXECUTION_CONCURRENCY, 4);
});

test("a step starts only after all of its upstream steps succeeded", async () => {
  const world = new ConcurrentWorld();
  // Diamond: a -> (b, c) -> d, plus an independent e.
  const plan = makePlan(["a", "b", "c", "d", "e"], {}, { b: ["a"], c: ["a"], d: ["b", "c"] });
  const deps = world.deps();
  const startedWhenDStarted: string[][] = [];
  const run = deps.run;
  deps.run = async (nodeId, step) => {
    if (nodeId === "d") {
      startedWhenDStarted.push(
        ["a", "b", "c"].filter((id) => world.statuses.get(id) === "succeeded"),
      );
    }
    return run(nodeId, step);
  };
  const result = await runNodeFlowGroupExecution(plan, deps, { pollIntervalMs: 0 });
  assert.equal(result.outcome, "completed");
  assert.deepEqual(startedWhenDStarted, [["a", "b", "c"]]);
  // a and e are the two roots and start together; b/c start together after a.
  assert.deepEqual(world.started.slice(0, 2), ["a", "e"]);
  assert.equal(world.started.at(-1), "d");
});

test("a failed step skips its dependants but never blocks independent siblings", async () => {
  const world = new ConcurrentWorld();
  world.outcome.set("b", "failed");
  // a -> b -> c, a -> d, plus independent e.
  const plan = makePlan(["a", "b", "c", "d", "e"], {}, { b: ["a"], c: ["b"], d: ["a"] });
  const result = await runNodeFlowGroupExecution(plan, world.deps(), { pollIntervalMs: 0 });

  assert.equal(result.outcome, "failed");
  assert.deepEqual(result.failedNodeIds, ["b"]);
  assert.equal(result.failedNodeId, "b");
  assert.equal(result.retryNodeId, "b");
  const byNode = new Map(result.steps.map((step) => [step.nodeId, step]));
  assert.equal(byNode.get("c")?.result, "blocked");
  assert.equal(byNode.get("c")?.error, "upstreamFailed");
  assert.equal(byNode.get("d")?.result, "succeeded");
  assert.equal(byNode.get("e")?.result, "succeeded");
  assert.equal(world.started.includes("c"), false);
});

test("blocking cascades through chains of dependants", async () => {
  const world = new ConcurrentWorld();
  world.outcome.set("a", "failed");
  const result = await runNodeFlowGroupExecution(makePlan(["a", "b", "c"]), world.deps(), {
    pollIntervalMs: 0,
  });
  assert.deepEqual(result.steps.map((step) => [step.nodeId, step.result]).sort(), [
    ["a", "failed"],
    ["b", "blocked"],
    ["c", "blocked"],
  ]);
  assert.deepEqual(world.started, ["a"]);
});

test("complete steps count as satisfied upstreams and never wait for a slot", async () => {
  const world = new ConcurrentWorld();
  world.complete.add("a");
  const plan = makePlan(["a", "b"], {}, { b: ["a"] });
  const result = await runNodeFlowGroupExecution(plan, world.deps(), {
    pollIntervalMs: 0,
    concurrency: 1,
  });
  assert.equal(result.outcome, "completed");
  assert.deepEqual(world.started, ["b"]);
  assert.equal(result.steps.find((step) => step.nodeId === "a")?.result, "skipped");
});

test("two group runs sharing a limiter stay under one global cap", async () => {
  const world = new ConcurrentWorld();
  const limiter = createNodeFlowConcurrencyLimiter(3);
  const first = runNodeFlowGroupExecution(makePlan(["a", "b", "c", "d"], {}, {}), world.deps(), {
    pollIntervalMs: 0,
    limiter,
  });
  const second = runNodeFlowGroupExecution(makePlan(["e", "f", "g", "h"], {}, {}), world.deps(), {
    pollIntervalMs: 0,
    limiter,
  });
  const [one, two] = await Promise.all([first, second]);
  assert.equal(one.outcome, "completed");
  assert.equal(two.outcome, "completed");
  assert.equal(world.started.length, 8);
  assert.equal(world.maxInFlight, 3);
});

test("cancelling stops new steps and reports cancelled", async () => {
  const world = new ConcurrentWorld();
  const deps = world.deps();
  const run = deps.run;
  deps.run = async (nodeId, step) => {
    const submission = await run(nodeId, step);
    world.cancelled = true;
    return submission;
  };
  const result = await runNodeFlowGroupExecution(
    makePlan(["a", "b", "c", "d", "e"], {}, {}),
    deps,
    { pollIntervalMs: 0, concurrency: 2 },
  );
  assert.equal(result.outcome, "cancelled");
  assert.ok(world.started.length <= 2);
  assert.equal(result.failedNodeId, null);
});

test("aborting the signal releases steps that still wait for a slot", async () => {
  const world = new ConcurrentWorld();
  const limiter = createNodeFlowConcurrencyLimiter(1);
  const held = await limiter.acquire();
  const abort = new AbortController();
  const pending = runNodeFlowGroupExecution(makePlan(["a", "b"], {}, {}), world.deps(), {
    pollIntervalMs: 0,
    limiter,
    signal: abort.signal,
  });
  world.cancelled = true;
  abort.abort();
  const result = await pending;
  held();
  assert.equal(result.outcome, "cancelled");
  assert.deepEqual(world.started, []);
});

test("the limiter hands out slots in order and release is idempotent", async () => {
  const limiter = createNodeFlowConcurrencyLimiter(1);
  const order: string[] = [];
  const releaseA = await limiter.acquire();
  const waitB = limiter.acquire().then((release) => {
    order.push("b");
    return release;
  });
  const waitC = limiter.acquire().then((release) => {
    order.push("c");
    return release;
  });
  await Promise.resolve();
  assert.deepEqual(order, []);
  releaseA();
  releaseA();
  const releaseB = await waitB;
  assert.deepEqual(order, ["b"]);
  releaseB();
  await waitC;
  assert.deepEqual(order, ["b", "c"]);
});

test("a blocked submission never reuses the stale succeeded run and skips dependants", async () => {
  const world = new GroupRunWorld();
  // The previous run succeeded, but its media was cleared, so the step must run again.
  world.statuses.set("a", "succeeded");
  const submitted: string[] = [];
  const deps = world.deps({
    isComplete: () => false,
    run: async (nodeId) => {
      submitted.push(nodeId);
      return { status: "blocked" };
    },
  });
  const result = await runNodeFlowGroupExecution(makePlan(["a", "b"]), deps);
  assert.equal(result.outcome, "failed");
  assert.deepEqual(submitted, ["a"]);
  assert.deepEqual(
    result.steps.map((step) => [step.nodeId, step.result, step.error]),
    [
      ["a", "failed", "notStarted"],
      ["b", "blocked", "upstreamFailed"],
    ],
  );
  assert.equal(result.retryNodeId, "a");
});

test("a failed submission fails the step with its error and blocks dependants", async () => {
  const world = new GroupRunWorld();
  world.statuses.set("a", "succeeded");
  const submitted: string[] = [];
  const deps = world.deps({
    isComplete: () => false,
    run: async (nodeId) => {
      submitted.push(nodeId);
      return { status: "failed", error: "saveFailed" };
    },
  });
  const result = await runNodeFlowGroupExecution(makePlan(["a", "b", "c"]), deps);
  assert.equal(result.outcome, "failed");
  assert.deepEqual(submitted, ["a"]);
  assert.equal(result.steps.find((step) => step.nodeId === "a")?.error, "saveFailed");
  assert.deepEqual(
    result.steps.filter((step) => step.result === "blocked").map((step) => step.nodeId),
    ["b", "c"],
  );
});

test("a succeeded status that still belongs to the pre-run run id is not a new success", async () => {
  const world = new GroupRunWorld();
  world.statuses.set("a", "failed");
  const deps = world.deps({
    getRunId: () => "run-1",
    run: async () => {
      // The guarded path claims success but the document never got a new run.
      world.statuses.set("a", "succeeded");
      return { status: "submitted" };
    },
  });
  const result = await runNodeFlowGroupExecution(makePlan(["a", "b"]), deps);
  assert.equal(result.outcome, "failed");
  assert.equal(result.steps.find((step) => step.nodeId === "a")?.error, "notStarted");
  assert.equal(result.steps.find((step) => step.nodeId === "b")?.result, "blocked");
});

test("a new run that succeeds with a new run id counts as succeeded", async () => {
  const world = new GroupRunWorld();
  world.statuses.set("a", "failed");
  let runId = "run-1";
  const deps = world.deps({
    getRunId: () => runId,
    run: async () => {
      runId = "run-2";
      world.statuses.set("a", "succeeded");
      return { status: "submitted" };
    },
    isComplete: () => runId === "run-2",
  });
  const result = await runNodeFlowGroupExecution(makePlan(["a"]), deps);
  assert.equal(result.outcome, "completed");
  assert.equal(result.steps[0]?.result, "succeeded");
});

test("a succeeded run without result media fails the step instead of unblocking dependants", async () => {
  const world = new GroupRunWorld();
  const submitted: string[] = [];
  const deps = world.deps({
    isComplete: () => false,
    run: async (nodeId) => {
      submitted.push(nodeId);
      world.statuses.set(nodeId, "succeeded");
      return { status: "submitted" };
    },
  });
  const result = await runNodeFlowGroupExecution(makePlan(["a", "b"]), deps);
  assert.equal(result.outcome, "failed");
  assert.deepEqual(submitted, ["a"]);
  assert.equal(result.steps.find((step) => step.nodeId === "a")?.error, "noResult");
});

test("a plan whose steps can never be scheduled reports a failure, not completion", async () => {
  const world = new GroupRunWorld();
  const result = await runNodeFlowGroupExecution(
    makePlan(["a", "b"], {}, { a: ["b"], b: ["a"] }),
    world.deps(),
  );
  assert.equal(result.outcome, "failed");
  assert.deepEqual(world.runs, []);
  assert.deepEqual(result.failedNodeIds, ["a", "b"]);
  assert.equal(result.steps[0]?.error, "unschedulable");
});

test("a mixed failed + unknown run recovers both in one pass and chains dependants", async () => {
  const world = new GroupRunWorld();
  world.statuses.set("a", "unknown");
  world.statuses.set("b", "failed");
  world.statuses.set("c", "idle");
  world.script.set("a", ["active", "succeeded"]);
  world.script.set("b", ["active", "succeeded"]);
  world.script.set("c", ["active", "succeeded"]);

  const result = await runNodeFlowGroupExecution(
    makePlan(["a", "b", "c"], {}, { c: ["a", "b"] }),
    world.deps(),
    { recoverUnknownNodeIds: new Set(["a", "b"]) },
  );

  assert.equal(result.outcome, "completed");
  assert.deepEqual([...world.runs].sort(), ["a", "b", "c"]);
  assert.equal(result.retryNodeId, null);
});

test("an unknown step that stays unknown after recovery is reported for the next retry", async () => {
  const world = new GroupRunWorld();
  world.statuses.set("a", "unknown");
  world.statuses.set("b", "failed");
  world.script.set("a", ["unknown"]);
  world.script.set("b", ["active", "succeeded"]);

  const result = await runNodeFlowGroupExecution(makePlan(["a", "b"], {}, {}), world.deps(), {
    recoverUnknownNodeIds: new Set(["a", "b"]),
  });

  assert.equal(result.outcome, "failed");
  assert.deepEqual(result.failedNodeIds, ["a"]);
  assert.equal(result.retryNodeId, "a");
  assert.equal(result.steps.find((step) => step.nodeId === "b")?.result, "succeeded");
});

test("a queued requote may complete with the same id only for the confirmed submission", async () => {
  for (const acceptedId of ["rejected-key", "other-key", undefined]) {
    const world = new GroupRunWorld();
    world.statuses.set("a", "failed");
    world.script.set("a", ["active", "succeeded"]);
    const plan = makePlan(["a"]);
    plan.steps[0].requoteRunId = "rejected-key";
    const deps = world.deps();
    const result = await runNodeFlowGroupExecution(plan, {
      ...deps,
      getRunId: () => "rejected-key",
      run: async (id, step) => ({ ...(await deps.run(id, step)), runId: acceptedId }),
    });
    assert.equal(result.outcome, acceptedId === "rejected-key" ? "completed" : "failed");
  }
});
