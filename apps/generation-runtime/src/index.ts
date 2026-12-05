import {
  createPostgresApimartReceiptRecorder,
  createPostgresFalReceiptRecorder,
} from "./callbacks/postgres";
import { handleRequest } from "./http";
import { runMediaCanary } from "./media-canary";
import { createHyperdriveClient } from "./outbox/repository";
import { PaymentNotificationWorkflow } from "./payment";
import type { RuntimeEnv } from "./runtime-env";
import { runScheduledRecovery } from "./scheduled";
import { GenerationWorkflow } from "./workflow/generation-workflow";

export { GenerationWorkflow, PaymentNotificationWorkflow };

export default {
  async fetch(request, env) {
    return handleRequest(
      request,
      env,
      env.GENERATION_WORKFLOW,
      env.PAYMENT_NOTIFICATION_WORKFLOW,
      createPostgresApimartReceiptRecorder(() =>
        createHyperdriveClient(env.HYPERDRIVE.connectionString),
      ),
      createPostgresFalReceiptRecorder(() =>
        createHyperdriveClient(env.HYPERDRIVE.connectionString),
      ),
      () => runMediaCanary(env),
    );
  },
  async scheduled(controller, env) {
    if (controller.cron === "0 * * * *") {
      const result = await runMediaCanary(env);
      if (!result.ok) throw new Error("Hourly media input canary failed");
      return;
    }
    await runScheduledRecovery(controller, env);
  },
} satisfies ExportedHandler<RuntimeEnv>;
