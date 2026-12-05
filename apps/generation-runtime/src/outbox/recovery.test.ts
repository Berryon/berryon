import { describe, expect, it, vi } from "vitest";
import { dispatchDueOutbox } from "./recovery";
import { DEFAULT_OUTBOX_OPTIONS, type OutboxClaim } from "./types";

const options = { ...DEFAULT_OUTBOX_OPTIONS, now: new Date("2026-09-06T00:00:00Z") };
const claim: OutboxClaim = {
  id: "outbox",
  taskId: "task",
  workflowInstanceId: "task",
  attemptCount: 1,
};

function repository(attemptCount: number) {
  return {
    claimDue: vi.fn().mockResolvedValue([{ ...claim, attemptCount }]),
    markDispatched: vi.fn().mockResolvedValue(true),
    markRetry: vi.fn().mockResolvedValue(true),
    settleExhausted: vi.fn().mockResolvedValue("dead"),
  };
}

describe("outbox recovery", () => {
  it("marks successful dispatches and leaves transient failures retryable", async () => {
    const repo = repository(1);
    const dispatch = vi.fn().mockResolvedValue({ kind: "created", workflowInstanceId: "task" });
    expect(await dispatchDueOutbox(repo, dispatch, options)).toMatchObject({ dispatched: 1 });
    dispatch.mockRejectedValueOnce(new Error("temporarily unavailable"));
    expect(await dispatchDueOutbox(repo, dispatch, options)).toMatchObject({ retried: 1 });
    expect(repo.settleExhausted).not.toHaveBeenCalled();
  });

  it("reconciles the last failed dispatch through the database fence", async () => {
    const repo = repository(8);
    const dispatch = vi.fn().mockRejectedValue(new Error("create and lookup timed out"));
    expect(await dispatchDueOutbox(repo, dispatch, options)).toMatchObject({ dead: 1 });
    expect(dispatch).toHaveBeenCalledOnce();
    expect(repo.settleExhausted).toHaveBeenCalledWith({ ...claim, attemptCount: 8 });
    expect(repo.markRetry).not.toHaveBeenCalled();
  });

  it.each(["dead", "dispatched", "fenced"] as const)(
    "does not redispatch an expired final claim when reconciliation returns %s",
    async (outcome) => {
      const repo = repository(9);
      repo.settleExhausted.mockResolvedValue(outcome);
      const dispatch = vi.fn();
      expect(await dispatchDueOutbox(repo, dispatch, options)).toMatchObject({ [outcome]: 1 });
      expect(dispatch).not.toHaveBeenCalled();
      expect(repo.markDispatched).not.toHaveBeenCalled();
    },
  );

  it("surfaces failed settlement without acknowledging or dispatching the claim", async () => {
    const repo = repository(9);
    repo.settleExhausted.mockRejectedValue(new Error("refund unavailable"));
    const dispatch = vi.fn();
    await expect(dispatchDueOutbox(repo, dispatch, options)).rejects.toThrow("refund unavailable");
    expect(repo.markDispatched).not.toHaveBeenCalled();
    expect(dispatch).not.toHaveBeenCalled();
  });
});
