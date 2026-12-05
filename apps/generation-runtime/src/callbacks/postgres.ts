import { createClientCloser } from "../adapters/postgres/store-queries";
import type { PostgresClient } from "../outbox/repository";
import type { ApimartReceiptRecorder } from "./apimart";
import type { FalReceiptRecorder } from "./fal";
import type { ReceiptRecorder, ReceiptResult } from "./shared";

export function createPostgresApimartReceiptRecorder(
  createClient: () => PostgresClient,
): ApimartReceiptRecorder {
  return createPostgresReceiptRecorder("apimart", createClient);
}

export function createPostgresFalReceiptRecorder(
  createClient: () => PostgresClient,
): FalReceiptRecorder {
  return createPostgresReceiptRecorder("fal", createClient);
}

function createPostgresReceiptRecorder(
  provider: "apimart" | "fal",
  createClient: () => PostgresClient,
): ReceiptRecorder {
  return async (receipt) => {
    const client = createClient();
    try {
      return (await client.begin(async (query): Promise<ReceiptResult> => {
        // Keep the same task -> attempt lock order as Workflow settlement and recovery.
        const [task] = await query`
          SELECT provider_request_id FROM generation_tasks
          WHERE id = ${receipt.taskId} AND execution_engine = 'cloudflare_workflow'
            AND provider = ${provider}
          FOR UPDATE
        `;
        if (!task) return "not_found";
        const [attempt] = await query`
          SELECT callback_request_id, provider_request_id FROM generation_attempts
          WHERE id = ${receipt.attemptId} AND task_id = ${receipt.taskId}
            AND provider = ${provider} AND started_at IS NOT NULL
          FOR UPDATE
        `;
        if (!attempt) return "not_found";
        const identities = [
          task.provider_request_id,
          attempt.provider_request_id,
          attempt.callback_request_id,
        ];
        if (identities.some((id) => id !== null && id !== receipt.providerRequestId)) {
          return "conflict";
        }
        if (attempt.callback_request_id === receipt.providerRequestId) return "accepted";
        // A late receipt survives timeout/refund/cancellation; it never changes task state or money.
        await query`
          UPDATE generation_attempts
          SET callback_request_id = ${receipt.providerRequestId}, recovery_pending = TRUE,
              updated_at = NOW()
          WHERE id = ${receipt.attemptId} AND task_id = ${receipt.taskId}
        `;
        return "accepted";
      })) as ReceiptResult;
    } finally {
      await createClientCloser(client)();
    }
  };
}
