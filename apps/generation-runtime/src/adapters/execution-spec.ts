import { type GenerationAdapterKind, readGenerationExecutionSpec } from "@repo/generation-core";
import type { PreparedAttempt, WorkflowTaskRecord } from "../workflow/contracts";

export function readCompiledSubmission(
  task: Pick<WorkflowTaskRecord, "provider" | "requestPayload">,
  adapterKind?: GenerationAdapterKind,
  attempt?: PreparedAttempt,
) {
  const spec = readGenerationExecutionSpec(task.requestPayload);
  if (!spec) return null;
  if (
    !spec.adapterKind.startsWith(`${task.provider}-`) ||
    (adapterKind !== undefined && spec.adapterKind !== adapterKind) ||
    (attempt !== undefined && spec.endpoint !== attempt.providerEndpoint)
  ) {
    throw new Error("compiled provider submission does not match adapter or attempt");
  }
  return spec;
}
