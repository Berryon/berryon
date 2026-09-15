import assert from "node:assert/strict";
import test from "node:test";
import { buildAgentProcessTrace } from "./agent-process-trace";

const t = (key: string) => key;
test("skill loading, reading and searching do not appear as editing", () => {
  const types = [
    "skill",
    "skill_read",
    "skill_search",
    "move_shape",
    "read_canvas",
    "generate_image",
  ];
  const trace = buildAgentProcessTrace(
    types.map((type) => ({ type, label: type, status: "success" as const })),
    false,
    false,
    t,
  )!;
  assert.deepEqual(
    trace.steps.map((step) => step.kind),
    ["skill", "skill", "skill", "edit", "observe", "generate"],
  );
});

test("trace stops animating on interruption and does not confuse submission with generation", () => {
  const action = {
    type: "read_canvas",
    label: "Read",
    toolCallId: "read-1",
    status: "pending" as const,
  };
  const live = buildAgentProcessTrace([action], true, false, t)!;
  assert.equal(live.status, "active");
  assert.equal(live.steps[0].status, "active");
  const stopped = buildAgentProcessTrace([action], false, false, t)!;
  assert.equal(stopped.status, "incomplete");
  assert.equal(stopped.steps[0].status, "pending");
  assert.equal(stopped.steps[0].description, "agentEvents.process.unconfirmed");
  const submitted = buildAgentProcessTrace(
    [{ ...action, type: "generate_image", status: "success", taskId: "task" }],
    false,
    false,
    t,
  )!;
  assert.equal(submitted.steps[0].description, "agentEvents.process.submitted");
  assert.equal(buildAgentProcessTrace([action], false, true, t)!.status, "error");
  assert.equal(buildAgentProcessTrace([], false, false, t), null);
});

test("run outcomes are authoritative; recovered tool errors do not fail the whole run", () => {
  const action = {
    type: "read_canvas",
    label: "Read",
    toolCallId: "read",
    status: "error" as const,
  };
  assert.equal(
    buildAgentProcessTrace([action], false, false, t, { status: "completed" })!.status,
    "complete",
  );
  for (const [status, display] of [
    ["cancelled", "cancelled"],
    ["blocked", "blocked"],
    ["interrupted", "incomplete"],
    ["limit_reached", "error"],
    ["failed", "error"],
  ] as const) {
    assert.equal(buildAgentProcessTrace([], false, false, t, { status })!.status, display);
  }
});
