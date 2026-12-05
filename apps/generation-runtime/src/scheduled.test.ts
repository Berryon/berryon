import { beforeEach, describe, expect, it, vi } from "vitest";
import { runScheduledRecovery } from "./scheduled";

const mocks = vi.hoisted(() => ({
  createHyperdriveClient: vi.fn(),
  recoverOutbox: vi.fn(),
  recoverErroredGenerationWorkflows: vi.fn(),
  recoverPaymentNotifications: vi.fn(),
}));

vi.mock("./outbox/repository", () => ({ createHyperdriveClient: mocks.createHyperdriveClient }));
vi.mock("./outbox/recovery", () => ({ recoverOutbox: mocks.recoverOutbox }));
vi.mock("./workflow/recovery", () => ({
  recoverErroredGenerationWorkflows: mocks.recoverErroredGenerationWorkflows,
}));
vi.mock("./payment/recovery", () => ({
  recoverPaymentNotifications: mocks.recoverPaymentNotifications,
}));

const generationSummary = {
  claimed: 1,
  dispatched: 1,
  retried: 0,
  dead: 0,
  fenced: 0,
};

const paymentSummary = {
  scanned: 2,
  created: 1,
  duplicates: 1,
  invalidInstances: [],
  dispatchFailures: [],
  purged: 3,
};

const workflowSummary = {
  scanned: 1,
  reconciled: 1,
  active: 0,
  failures: [],
};

function environment() {
  return {
    HYPERDRIVE: { connectionString: "postgres://runtime" },
    GENERATION_WORKFLOW: {},
    PAYMENT_NOTIFICATION_WORKFLOW: {},
    PAYMENT_NOTIFICATIONS_ENABLED: "true",
  } as unknown as Parameters<typeof runScheduledRecovery>[1];
}

function controller() {
  return { noRetry: vi.fn() };
}

describe("scheduled recovery", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.createHyperdriveClient.mockReturnValue({ end: vi.fn().mockResolvedValue(undefined) });
    mocks.recoverOutbox.mockResolvedValue(generationSummary);
    mocks.recoverErroredGenerationWorkflows.mockResolvedValue(workflowSummary);
    mocks.recoverPaymentNotifications.mockResolvedValue(paymentSummary);
  });

  it("runs generation and payment recovery on one Hyperdrive client and logs both summaries", async () => {
    const currentController = controller();
    const log = vi.spyOn(console, "log").mockImplementation(() => undefined);
    try {
      await runScheduledRecovery(
        currentController as unknown as ScheduledController,
        environment(),
      );

      const connection = mocks.createHyperdriveClient.mock.results[0]?.value;
      expect(mocks.createHyperdriveClient).toHaveBeenCalledOnce();
      expect(mocks.recoverOutbox).toHaveBeenCalledWith(connection, expect.anything());
      expect(mocks.recoverErroredGenerationWorkflows).toHaveBeenCalledWith(
        connection,
        expect.anything(),
      );
      expect(mocks.recoverPaymentNotifications).toHaveBeenCalledWith(connection, expect.anything());
      expect(connection.end).toHaveBeenCalledWith({ timeout: 1 });
      expect(log).toHaveBeenCalledWith(
        JSON.stringify({ event: "generation_outbox_recovery", ...generationSummary }),
      );
      expect(log).toHaveBeenCalledWith(
        JSON.stringify({ event: "generation_workflow_recovery", ...workflowSummary }),
      );
      expect(log).toHaveBeenCalledWith(
        JSON.stringify({ event: "payment_notification_recovery", ...paymentSummary }),
      );
      expect(currentController.noRetry).not.toHaveBeenCalled();
    } finally {
      log.mockRestore();
    }
  });

  it("does not claim payment rows while legacy payment polling owns delivery", async () => {
    await runScheduledRecovery({ noRetry: vi.fn() } as never, {
      ...environment(),
      PAYMENT_NOTIFICATIONS_ENABLED: "false",
    });

    expect(mocks.recoverOutbox).toHaveBeenCalledOnce();
    expect(mocks.recoverErroredGenerationWorkflows).toHaveBeenCalledOnce();
    expect(mocks.recoverPaymentNotifications).not.toHaveBeenCalled();
  });

  it("continues payment recovery when generation fails, then noRetries and throws", async () => {
    const currentController = controller();
    const errorLog = vi.spyOn(console, "error").mockImplementation(() => undefined);
    mocks.recoverOutbox.mockRejectedValueOnce(new Error("generation database unavailable"));
    try {
      await expect(
        runScheduledRecovery(currentController as unknown as ScheduledController, environment()),
      ).rejects.toThrow("scheduled recovery failed");

      expect(mocks.recoverPaymentNotifications).toHaveBeenCalledOnce();
      expect(errorLog).toHaveBeenCalledWith(
        JSON.stringify({
          event: "generation_outbox_recovery_failed",
          error: "generation database unavailable",
        }),
      );
      expect(currentController.noRetry).toHaveBeenCalledOnce();
      expect(mocks.createHyperdriveClient.mock.results[0]?.value.end).toHaveBeenCalledOnce();
    } finally {
      errorLog.mockRestore();
    }
  });

  it("treats payment dispatch failures as a scheduled failure after logging its summary", async () => {
    const currentController = controller();
    const log = vi.spyOn(console, "log").mockImplementation(() => undefined);
    const summary = {
      ...paymentSummary,
      dispatchFailures: [{ notificationId: "notification-1", error: "workflow unavailable" }],
    };
    mocks.recoverPaymentNotifications.mockResolvedValueOnce(summary);
    try {
      await expect(
        runScheduledRecovery(currentController as unknown as ScheduledController, environment()),
      ).rejects.toThrow("scheduled recovery failed");

      expect(log).toHaveBeenCalledWith(
        JSON.stringify({ event: "payment_notification_recovery", ...summary }),
      );
      expect(currentController.noRetry).toHaveBeenCalledOnce();
      expect(mocks.createHyperdriveClient.mock.results[0]?.value.end).toHaveBeenCalledWith({
        timeout: 1,
      });
    } finally {
      log.mockRestore();
    }
  });
});
