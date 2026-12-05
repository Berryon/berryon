import { recoverOutbox } from "./outbox/recovery";
import { createHyperdriveClient } from "./outbox/repository";
import { paymentNotificationsEnabled } from "./payment/enabled";
import { recoverPaymentNotifications } from "./payment/recovery";
import type { RuntimeEnv } from "./runtime-env";
import { recoverErroredGenerationWorkflows } from "./workflow/recovery";

export async function runScheduledRecovery(
  controller: ScheduledController,
  env: Pick<
    RuntimeEnv,
    | "HYPERDRIVE"
    | "GENERATION_WORKFLOW"
    | "PAYMENT_NOTIFICATION_WORKFLOW"
    | "PAYMENT_NOTIFICATIONS_ENABLED"
  >,
): Promise<void> {
  const client = createHyperdriveClient(env.HYPERDRIVE.connectionString);
  const failures: unknown[] = [];

  try {
    try {
      const summary = await recoverOutbox(client, env.GENERATION_WORKFLOW);
      console.log(JSON.stringify({ event: "generation_outbox_recovery", ...summary }));
    } catch (error) {
      failures.push(error);
      console.error(
        JSON.stringify({
          event: "generation_outbox_recovery_failed",
          error: error instanceof Error ? error.message : "unknown error",
        }),
      );
    }

    try {
      const summary = await recoverErroredGenerationWorkflows(client, env.GENERATION_WORKFLOW);
      console.log(JSON.stringify({ event: "generation_workflow_recovery", ...summary }));
      if (summary.failures.length > 0) {
        failures.push(
          new Error(`generation workflow recovery failed for ${summary.failures.length} task(s)`),
        );
      }
    } catch (error) {
      failures.push(error);
      console.error(
        JSON.stringify({
          event: "generation_workflow_recovery_failed",
          error: error instanceof Error ? error.message : "unknown error",
        }),
      );
    }

    if (paymentNotificationsEnabled(env.PAYMENT_NOTIFICATIONS_ENABLED)) {
      try {
        const summary = await recoverPaymentNotifications(
          client,
          env.PAYMENT_NOTIFICATION_WORKFLOW,
        );
        console.log(JSON.stringify({ event: "payment_notification_recovery", ...summary }));
        if (summary.dispatchFailures.length > 0) {
          failures.push(
            new Error(
              `payment notification recovery failed for ${summary.dispatchFailures.length} row(s)`,
            ),
          );
        }
      } catch (error) {
        failures.push(error);
        console.error(
          JSON.stringify({
            event: "payment_notification_recovery_failed",
            error: error instanceof Error ? error.message : "unknown error",
          }),
        );
      }
    }

    if (failures.length > 0) {
      controller.noRetry();
      throw new AggregateError(failures, "scheduled recovery failed");
    }
  } finally {
    try {
      await client.end({ timeout: 1 });
    } catch {
      // Do not turn a completed recovery pass into a retry because cleanup
      // raced a Worker shutdown.
    }
  }
}
