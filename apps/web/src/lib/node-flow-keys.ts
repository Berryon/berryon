import { ownsOverlayKeyboard } from "./overlay-keyboard";

export function isNodeFlowShortcutTarget(target: EventTarget | null, ownMenu?: HTMLElement | null) {
  if (!(target instanceof Element)) return true;
  if (
    target.closest(
      'input, textarea, select, [contenteditable]:not([contenteditable="false"]), [role="textbox"]',
    )
  )
    return false;
  if (ownMenu && target.closest('[role="menu"]') === ownMenu) return true;
  return !ownsOverlayKeyboard(target);
}

export function nodeFlowMenuShortcut(event: KeyboardEvent) {
  if (event.altKey) return null;
  const key = event.key.toLowerCase();
  if (event.metaKey || event.ctrlKey) {
    if (key === "z") return event.shiftKey ? "redo" : "undo";
    if (event.shiftKey) return null;
    if (key === "c") return "copy";
    if (key === "v") return "paste";
    if (key === "d") return "duplicate";
  }
  if (key === "backspace" || key === "delete") return "delete";
  return null;
}

export function resolveNodeFlowMenuTargetIds(
  menuNodeId: string | null | undefined,
  selectedIds: readonly string[],
): string[] {
  if (!menuNodeId) return [...selectedIds];
  return selectedIds.includes(menuNodeId) ? [...selectedIds] : [menuNodeId];
}
