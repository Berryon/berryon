import assert from "node:assert/strict";
import test from "node:test";
import { findGenerationRuntimeBoundaryViolations } from "./check-generation-runtime-boundary";

test("allows Workflow lane leases and independent outbox retry fields", () => {
  assert.deepEqual(
    findGenerationRuntimeBoundaryViolations({
      path: "apps/generation-runtime/src/outbox/repository.ts",
      content:
        "SELECT attempt_count, next_attempt_at FROM generation_dispatch_outbox FOR UPDATE SKIP LOCKED",
    }),
    [],
  );
  assert.deepEqual(
    findGenerationRuntimeBoundaryViolations({
      path: "apps/generation-runtime/src/adapters/postgres/store.ts",
      content: "SELECT lane_key, expires_at FROM generation_lane_leases",
    }),
    [],
  );
});

test("rejects legacy repository, heartbeat, and task retry field dependencies", () => {
  const cases = [
    {
      content: 'import { GenerationTaskRepository } from "../../../api/generation-task-repository"',
      expected: "legacy task repository",
    },
    { content: "SELECT heartbeat_at FROM generation_tasks", expected: "heartbeat fields" },
    { content: "SELECT next_attempt_at FROM generation_tasks", expected: "next_attempt_at" },
    { content: "SELECT attempt_count FROM generation_tasks", expected: "attempt_count" },
  ];

  for (const [index, input] of cases.entries()) {
    const violations = findGenerationRuntimeBoundaryViolations({
      path: `apps/generation-runtime/src/example-${index}.ts`,
      content: input.content,
    });
    assert.equal(
      violations.some((violation) => violation.rule.includes(input.expected)),
      true,
    );
  }
});

test("rejects SKIP LOCKED polling of generation_tasks but not an outbox", () => {
  const violations = findGenerationRuntimeBoundaryViolations({
    path: "apps/generation-runtime/src/bad-poller.ts",
    content: `
      WITH next_task AS (
        SELECT id FROM generation_tasks
        WHERE status = 'queued'
        FOR UPDATE SKIP LOCKED
      )
      UPDATE generation_tasks SET status = 'running'
    `,
  });

  assert.equal(
    violations.some((violation) => violation.rule.includes("SKIP LOCKED")),
    true,
  );
});
