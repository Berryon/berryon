import type { Node as ProseMirrorNode } from "@tiptap/pm/model";
import { NodeSelection, type Transaction } from "@tiptap/pm/state";

/** Where a prompt chip came from and where it should be inserted after deletion. */
export interface NodeFlowPromptChipMovePlan {
  /** Chip start position in the current document. */
  from: number;
  /** Insertion position in the document coordinates after the chip is deleted. */
  insertAt: number;
  /** Start position of the moved chip after insertion (equals insertAt). */
  selectionAt: number;
}

/** The minimal TipTap editor surface needed to execute one chip move. */
export interface NodeFlowPromptChipMoveEditor {
  state: { doc: ProseMirrorNode; tr: Transaction };
  view: { dispatch(transaction: Transaction): void };
  commands: { focus(): void };
}

/**
 * Plans moving an inline prompt chip one sibling earlier (-1) or later (1) (RF08).
 *
 * The chip is an inline atom with a stable node size, but its neighbours can be text nodes of any
 * length, so the "later" neighbour must be resolved at the chip end rather than the chip start.
 * Returns null at the first/last inline position, for invalid positions, or when there is no chip
 * starting at `position`.
 */
export function planNodeFlowPromptChipMove(
  doc: ProseMirrorNode,
  position: number,
  direction: -1 | 1,
): NodeFlowPromptChipMovePlan | null {
  if (!Number.isInteger(position) || position < 0 || position > doc.content.size) return null;
  const resolved = doc.resolve(position);
  const chip = resolved.nodeAfter;
  if (!chip) return null;
  if (direction === -1) {
    const nodeBefore = resolved.nodeBefore;
    if (!nodeBefore) return null;
    // Deleting the chip leaves everything before it in place, so the neighbour start is stable.
    const insertAt = position - nodeBefore.nodeSize;
    return { from: position, insertAt, selectionAt: insertAt };
  }
  // Resolve at the chip end: a following text node can span more than one position.
  const nodeAfter = doc.resolve(position + chip.nodeSize).nodeAfter;
  if (!nodeAfter) return null;
  const insertAt = position + nodeAfter.nodeSize;
  return { from: position, insertAt, selectionAt: insertAt };
}

/**
 * Moves a prompt chip one inline sibling earlier/later as a single transaction.
 *
 * Boundary moves return false without dispatching, so callers keep the current editor state.
 */
export function moveNodeFlowPromptChip(
  editor: NodeFlowPromptChipMoveEditor,
  position: number,
  direction: -1 | 1,
): boolean {
  const doc = editor.state.doc;
  const plan = planNodeFlowPromptChipMove(doc, position, direction);
  if (!plan) return false;
  const node = doc.nodeAt(plan.from);
  if (!node) return false;
  const tr = editor.state.tr;
  tr.delete(plan.from, plan.from + node.nodeSize);
  tr.insert(plan.insertAt, node.type.create(node.attrs, node.content, node.marks));
  tr.setSelection(NodeSelection.create(tr.doc, plan.selectionAt));
  editor.view.dispatch(tr);
  editor.commands.focus();
  return true;
}
