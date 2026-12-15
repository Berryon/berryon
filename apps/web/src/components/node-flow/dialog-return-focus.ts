import { useCallback, useLayoutEffect, useRef } from "react";

/**
 * Node-canvas dialogs open from a double-click or a toolbar button, never a Radix `Trigger`.
 * Radix then has no element to restore on close and leaves focus on `<body>`, which drops
 * the canvas's keyboard context. Remember what had focus when the dialog opened and return to
 * it, or to the node itself when that element was re-rendered away meanwhile.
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
      const target =
        origin.current?.isConnected && origin.current !== document.body
          ? origin.current
          : document.querySelector<HTMLElement>(
              `.react-flow__node[data-id="${CSS.escape(nodeId)}"]`,
            );
      origin.current = null;
      target?.focus({ preventScroll: true });
    },
    [nodeId],
  );
}
