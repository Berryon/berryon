/**
 * Pure, retryable failure collection for asset uploads (matrix AS02/HI09).
 *
 * Only files whose upload pipeline failed are collected; local validation rejections are not
 * retryable and never enter this state. The state is immutable so the hook can safely hand its
 * arrays to consumers and React can bail out when a failure was already collected.
 */
export interface NodeFlowUploadFailureState {
  files: File[];
}

/** Stable identity for dedupe: same file content metadata is the same retry candidate. */
function uploadFailureKey(file: Pick<File, "name" | "size" | "lastModified" | "type">): string {
  return `${file.name}\u0000${file.size}\u0000${file.lastModified}\u0000${file.type}`;
}

export function createEmptyUploadFailures(): NodeFlowUploadFailureState {
  return { files: [] };
}

/** Appends a failed file in first-seen order; duplicates return the same state object. */
export function addUploadFailure(
  state: NodeFlowUploadFailureState,
  file: File,
): NodeFlowUploadFailureState {
  const key = uploadFailureKey(file);
  if (state.files.some((existing) => uploadFailureKey(existing) === key)) return state;
  return { files: [...state.files, file] };
}

export function clearUploadFailures(): NodeFlowUploadFailureState {
  return { files: [] };
}

/** Returns a retry candidate copy; a blocked hook (already uploading) yields no candidates. */
export function selectRetryableUploadFailures(
  state: NodeFlowUploadFailureState,
  blocked: boolean,
): File[] {
  return blocked ? [] : [...state.files];
}
