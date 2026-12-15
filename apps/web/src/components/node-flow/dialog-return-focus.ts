import { useCallback, useLayoutEffect, useRef } from "react";

const OPEN_DIALOG = '[role="dialog"], [role="alertdialog"]';

/**
 * Node-canvas dialogs open from a double-click or a toolbar button, never a Radix `Trigger`.
 * Radix then has no element to restore on close and leaves focus on `<body>`, which drops
 * the canvas's keyboard context. Remember what had focus when the dialog opened and return to
 * it, or to the node itself when that element was re-rendered away or can no longer take focus
 * (disabled, or a body that became unfocusable when its node locked).
 */
export function useNodeFlowDialogReturnFocus(open: boolean, nodeId: string) {
  const origin = useRef<HTMLElement | null>(null);
  // Layout effects run before Radix's FocusScope moves focus into the dialog.
  useLayoutEffect(() => {
    if (open && document.activeElement instanceof HTMLElement)
      origin.current = document.activeElement;
  }, [open]);
  return useCallback(
    (event: Event) => {
      event.preventDefault();
      const remembered = origin.current;
      origin.current = null;
      // Radix fires this on a timer after unmount. If the dialog closed because another one
      // opened, focus already lives in that dialog and must stay there.
      const owner = document.activeElement?.closest(OPEN_DIALOG);
      if (owner && owner !== event.target) return;
      if (remembered?.isConnected && remembered !== document.body) {
        remembered.focus({ preventScroll: true });
        if (document.activeElement === remembered) return;
      }
      document
        .querySelector<HTMLElement>(`.react-flow__node[data-id="${CSS.escape(nodeId)}"]`)
        ?.focus({ preventScroll: true });
    },
    [nodeId],
  );
}
