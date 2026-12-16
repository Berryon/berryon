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

/**
 * Cmd/Ctrl+V while a node-canvas menu is open: the menu closes and the browser's native `paste`
 * event pastes from its permission-free `clipboardData`. It is deliberately not a menu shortcut,
 * because the menu's Paste action reads the async clipboard API, which may prompt.
 */
export function isNodeFlowNativePasteKey(event: KeyboardEvent) {
  return (
    (event.metaKey || event.ctrlKey) &&
    !event.altKey &&
    !event.shiftKey &&
    event.key.toLowerCase() === "v"
  );
}

export function nodeFlowMenuShortcut(event: KeyboardEvent) {
  if (event.altKey) return null;
  const key = event.key.toLowerCase();
  if (event.metaKey || event.ctrlKey) {
    if (key === "z") return event.shiftKey ? "redo" : "undo";
    if (event.shiftKey) return null;
    if (key === "c") return "copy";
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
