import { beforeEach, expect, it, vi } from "vitest";
import type { GenerationWorkflowBindingLike } from "../dispatch/dispatch";
import type { PostgresClient } from "../outbox/repository";
import { recoverErroredGenerationWorkflows } from "./recovery";

const settleDeliveryTimeoutTx = vi.hoisted(() => vi.fn());
vi.mock("../adapters/postgres/settlement-preflight", () => ({ settleDeliveryTimeoutTx }));

const now = new Date("2026-09-21T10:10:00Z");
const row = {
  taskId: "task",
  workflowInstanceId: "task",
  status: "running",
  errorCode: null,
  creditsReservationStatus: "reserved",
  cancellationRequestedAt: null,
  deletedAt: null,
  createdAt: new Date("2026-09-21T10:06:00Z"),
  updatedAt: new Date("2026-09-21T10:08:00Z"),
  updatedAtVersion: "2026-09-21T10:08:00.000Z",
  attemptStatus: "waiting_provider",
  attemptStartedAt: new Date("2026-09-21T10:06:01Z"),
  providerRequestId: "provider-task" as string | null,
  callbackRequestId: null,
  hasOutputs: false,
  recoveryPending: true,
};

function fixture(overrides: Partial<typeof row> = {}, state = "complete", expired = false) {
  const selected = { ...row, ...overrides };
  const tx = {
    unsafe: vi.fn(async (query: string) => {
      if (query.includes("pg_try_advisory")) return [{ acquired: true }];
      if (query.startsWith("SELECT")) return [selected];
      return [{ id: selected.taskId }];
    }),
  };
  const client = {
    unsafe: vi.fn(async (query: string, parameters: unknown[]) => {
      if (query.startsWith('SELECT id AS "taskId"')) {
        return expired && parameters[1] === null ? [{ taskId: selected.taskId }] : [];
      }
      return !expired && parameters[5] === null ? [selected] : [];
    }),
    begin: vi.fn(async (callback) => callback(tx)),
  } as unknown as PostgresClient;
  const restart = vi.fn().mockResolvedValue(undefined);
  const workflow = {
    get: vi.fn().mockResolvedValue({ status: async () => ({ status: state }), restart }),
  } as unknown as GenerationWorkflowBindingLike;
  return { client, workflow, restart, tx };
}

beforeEach(() => {
  vi.clearAllMocks();
  settleDeliveryTimeoutTx.mockResolvedValue(null);
});

it.each(["complete", "errored", "terminated"])(
  "resumes ended %s instances without creating a new request",
  async (state) => {
    const { client, workflow, restart } = fixture({}, state);
    await expect(recoverErroredGenerationWorkflows(client, workflow, now)).resolves.toMatchObject({
      scanned: 1,
      reconciled: 1,
      failures: [],
    });
    expect(restart).toHaveBeenCalledOnce();
  },
);

it.each(["running", "waiting", "queued", "paused", "unknown"])(
  "does not restart a %s instance",
  async (state) => {
    const { client, workflow, restart, tx } = fixture({}, state);
    await expect(recoverErroredGenerationWorkflows(client, workflow, now)).resolves.toMatchObject({
      active: 1,
    });
    expect(restart).not.toHaveBeenCalled();
    expect(tx.unsafe).toHaveBeenCalledWith(expect.stringContaining("RETURNING id"), [
      row.taskId,
      now.toISOString(),
      row.updatedAtVersion,
    ]);
  },
);

it("settles the overall deadline before any Workflow read and does not immediately restart", async () => {
  const { client, workflow, restart } = fixture({}, "complete", true);
  settleDeliveryTimeoutTx.mockResolvedValue({ status: "failed" });
  await expect(recoverErroredGenerationWorkflows(client, workflow, now)).resolves.toMatchObject({
    reconciled: 1,
  });
  expect(settleDeliveryTimeoutTx).toHaveBeenCalledWith(expect.anything(), "task", now);
  expect(workflow.get).not.toHaveBeenCalled();
  expect(restart).not.toHaveBeenCalled();
  expect(client.unsafe).toHaveBeenCalledWith(expect.stringContaining("ORDER BY id"), [
    now.toISOString(),
    "task",
    100,
  ]);
});

it("does not restart an ambiguous submission without an identity", async () => {
  const { client, workflow, restart } = fixture({
    providerRequestId: null,
    attemptStatus: "submission_unknown",
  });
  await recoverErroredGenerationWorkflows(client, workflow, now);
  expect(restart).not.toHaveBeenCalled();
});

it("does not restart within the persisted cooldown even if Workflow status is stale", async () => {
  const { client, workflow, restart } = fixture({ updatedAt: new Date(now.getTime() - 1_000) });
  await recoverErroredGenerationWorkflows(client, workflow, now);
  expect(restart).not.toHaveBeenCalled();
});

it("never resumes a definitively failed attempt even when a callback marks recovery pending", async () => {
  const { client, workflow, restart } = fixture({ attemptStatus: "failed" });
  await recoverErroredGenerationWorkflows(client, workflow, now);
  expect(restart).not.toHaveBeenCalled();
});

it("advances the deadline cursor after an individual settlement failure", async () => {
  const { client, workflow } = fixture({}, "complete", true);
  settleDeliveryTimeoutTx.mockRejectedValue(new TypeError("private database details"));
  const summary = await recoverErroredGenerationWorkflows(client, workflow, now);
  expect(summary.failures).toEqual([{ taskId: "task", error: "TypeError" }]);
  expect(client.unsafe).toHaveBeenCalledWith(expect.stringContaining("ORDER BY id"), [
    now.toISOString(),
    "task",
    100,
  ]);
});

it("drains the resume page through a final empty keyset page", async () => {
  const { client, workflow } = fixture();
  await recoverErroredGenerationWorkflows(client, workflow, now);
  expect(client.unsafe).toHaveBeenLastCalledWith(expect.stringContaining("ORDER BY task.id"), [
    now.toISOString(),
    "2026-09-21T10:08:00.000Z",
    "2026-09-20T10:10:00.000Z",
    25,
    "2026-09-21T10:09:30.000Z",
    "task",
  ]);
});
