import { recordGenerationTaskProviderRequestId } from "./generation-task-finalization";
import type { ClaimedTaskExecutionPayload } from "./generation-task-repository";

type ProviderRequestTask = Pick<
  ClaimedTaskExecutionPayload,
  "id" | "attemptCount" | "provider" | "providerRequestId"
>;

export function createProviderRequestIdRecorder(task: ProviderRequestTask) {
  let providerRequestId = task.providerRequestId ?? null;
  let write: Promise<unknown> = Promise.resolve();

  const record = (requestId?: string | null) => {
    const trimmed = requestId?.trim();
    if (!trimmed || trimmed === providerRequestId) return;

    providerRequestId = trimmed;
    write = recordGenerationTaskProviderRequestId(
      { id: task.id, attemptCount: task.attemptCount },
      trimmed,
    ).catch((error) => {
      console.warn("[provider-request-id] Failed to persist request id", {
        taskId: task.id,
        provider: task.provider,
        providerRequestId: trimmed,
        error: error instanceof Error ? error.message : String(error),
      });
    });
  };

  return {
    record,
    flush: () => write,
    current: () => providerRequestId,
  };
}
