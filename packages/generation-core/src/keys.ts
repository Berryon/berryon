function assertPathSegment(value: string, name: string): void {
  const containsControlCharacter = [...value].some((character) => {
    const codePoint = character.codePointAt(0) ?? 0;
    return codePoint <= 31 || codePoint === 127;
  });
  if (value.length === 0 || value.includes("/") || containsControlCharacter) {
    throw new Error(`${name} must be a non-empty path-safe identifier`);
  }
}

export function buildSubmissionKey(taskId: string, attemptId: string): string {
  assertPathSegment(taskId, "taskId");
  assertPathSegment(attemptId, "attemptId");
  return `berryon:generation:submission:${taskId}:${attemptId}`;
}

export function buildResultKey(taskId: string, attemptId: string, outputIndex: number): string {
  assertPathSegment(taskId, "taskId");
  assertPathSegment(attemptId, "attemptId");
  if (!Number.isInteger(outputIndex) || outputIndex < 0) {
    throw new Error("outputIndex must be a non-negative integer");
  }

  return `generation-results/${taskId}/${attemptId}/${outputIndex}`;
}
