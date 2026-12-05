/**
 * Multi-node common branch (matrix RF09).
 *
 * When a node that belongs to a multi-selection continues a branch from one of its ports, the new
 * node is fed by every selected node instead of only the clicked one. The selected ids arrive in
 * canvas document order (React Flow keeps nodes in document order), so the created input edges keep
 * a stable, inspectable order. A single selection, or a port used on a node outside the selection,
 * keeps the original single-source behaviour.
 *
 * Pure and read-only; the caller owns selection and document mutation.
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
