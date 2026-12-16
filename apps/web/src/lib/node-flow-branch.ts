/**
 * Branching from a selected node in a multi-selection connects every selected node, in
 * caller-provided document order. Other gestures keep one source. This planner is read-only.
 */
export function resolveNodeFlowBranchSourceIds(
  anchorId: string,
  selectedIds: readonly string[],
): string[] {
  const anchor = typeof anchorId === "string" ? anchorId : "";
  if (!anchor) return [];
  const unique: string[] = [];
  for (const id of selectedIds) {
    if (typeof id !== "string" || id.length === 0 || unique.includes(id)) continue;
    unique.push(id);
  }
  if (unique.length < 2 || !unique.includes(anchor)) return [anchor];
  return unique;
}
