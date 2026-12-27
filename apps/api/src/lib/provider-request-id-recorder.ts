import { recordGenerationTaskProviderRequestId } from "./generation-task-finalization";
import type { ClaimedTaskExecutionPayload } from "./generation-task-repository";
import { credentialFingerprint } from "./media-byok-context";
import { isSelfHostMode } from "./self-host-mode";

type ProviderRequestTask = Pick<
  ClaimedTaskExecutionPayload,
  "id" | "attemptCount" | "provider" | "providerRequestId"
>;

export function createProviderRequestIdRecorder(task: ProviderRequestTask) {
  let providerRequestId = task.providerRequestId ?? null;
  let write: Promise<unknown> = Promise.resolve();

  const record = (requestId?: string | null, falEndpoint?: string) => {
    const trimmed = requestId?.trim();
    if (!trimmed || trimmed === providerRequestId) return;

    providerRequestId = trimmed;
    const credentials = isSelfHostMode() ? credentialFingerprint(task.provider) : undefined;
    write = recordGenerationTaskProviderRequestId(
      { id: task.id, attemptCount: task.attemptCount },
      trimmed,
      credentials && (task.provider === "apimart" || falEndpoint)
        ? { requestId: trimmed, credentials, falEndpoint }
        : undefined,
    ).catch((error) => {
      console.warn("[provider-request-id] Failed to persist request id", {
        taskId: task.id,
        provider: task.provider,
        providerRequestId: trimmed,
        error: error instanceof Error ? error.message : String(error),
      });
    });
    if (isSelfHostMode()) return write;
  };

  return {
    record,
    flush: () => write,
    current: () => providerRequestId,
  };
}
