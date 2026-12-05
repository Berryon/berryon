import { type DiscardResponse, parseDiscardRequest } from "./contracts.js";
import { createResultKey } from "./policy.js";

export async function discardMaterializedArtifacts(
  bucket: R2Bucket,
  input: unknown,
): Promise<DiscardResponse> {
  const request = parseDiscardRequest(input);
  const keys = request.indexes.flatMap((index) => {
    const key = createResultKey(request.taskId, request.attemptId, index);
    return [
      key,
      `${key}_cover.webp`,
      `generation-results/${request.taskId}/${request.attemptId}-plate/${index}`,
      `generation-prepared/${request.taskId}/${request.attemptId}-plate/${index}`,
      `generation-results/${request.taskId}/${request.attemptId}-logo/${index}`,
      `generation-prepared/${request.taskId}/${request.attemptId}-logo/${index}`,
    ];
  });
  await bucket.delete(keys);
  return { status: "discarded", deleted: request.indexes.length };
}
