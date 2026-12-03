/**
 * Insert a reference token (e.g. `@image1`, `@video1`, `@audio1`) into a prompt string at the
 * requested caret/selection range with clean spacing, returning the updated text and next caret.
 */
export function insertPromptToken(
  prompt: string,
  token: string,
  selection?: { start: number; end: number } | null,
): { nextCursor: number; nextPrompt: string } {
  const cleanToken = token.trim();
  if (!cleanToken) {
    return { nextCursor: prompt.length, nextPrompt: prompt };
  }
  const start = clamp(selection?.start ?? prompt.length, 0, prompt.length);
  const end = clamp(selection?.end ?? start, start, prompt.length);
  const before = prompt.slice(0, start);
  const after = prompt.slice(end);
  const needsLeadingSpace = before.length > 0 && !/\s$/.test(before);
  const needsTrailingSpace = after.length === 0 || !/^\s/.test(after);
  const inserted = `${needsLeadingSpace ? " " : ""}${cleanToken}${needsTrailingSpace ? " " : ""}`;
  return {
    nextCursor: before.length + inserted.length,
    nextPrompt: `${before}${inserted}${after}`,
  };
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(Math.max(value, min), max);
}
