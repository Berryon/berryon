/**
 * Pure keyboard shortcut mapping for the @ reference mention picker (matrix RF07).
 *
 * Rows are addressed by the plain digits 1-9 in their flattened keyboard order; there are no text
 * modifiers and no locale-specific labels involved.
 */
export const NODE_FLOW_MENTION_SHORTCUT_LIMIT = 9;

/** Maps a `KeyboardEvent.key` digit to a row offset; unusable keys or rows report null. */
export function getNodeFlowMentionShortcutIndex(key: string, rowCount: number): number | null {
  if (key.length !== 1) return null;
  const digit = key.charCodeAt(0) - 48;
  if (!Number.isInteger(digit) || digit < 1 || digit > NODE_FLOW_MENTION_SHORTCUT_LIMIT)
    return null;
  if (!Number.isFinite(rowCount) || rowCount <= 0) return null;
  const index = digit - 1;
  return index < Math.floor(rowCount) ? index : null;
}
