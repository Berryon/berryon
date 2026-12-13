const OVERLAY_OWNER_SELECTOR =
  '[role="menu"], [role="dialog"], [role="alertdialog"], [role="listbox"], [aria-haspopup][aria-expanded="true"], [data-canvas-shortcuts="off"]';

export const OPEN_RADIX_OVERLAY_SELECTOR =
  ':is([role="dialog"], [role="alertdialog"], [role="menu"], [role="listbox"])[data-state="open"]';

export function isEditableKeyboardTarget(el: unknown): boolean {
  if (!el || typeof el !== "object") return false;
  if (
    (typeof HTMLInputElement !== "undefined" && el instanceof HTMLInputElement) ||
    (typeof HTMLTextAreaElement !== "undefined" && el instanceof HTMLTextAreaElement) ||
    (typeof HTMLSelectElement !== "undefined" && el instanceof HTMLSelectElement)
  ) {
    return true;
  }
  const element = el as {
    tagName?: string;
    isContentEditable?: boolean;
    getAttribute?: (name: string) => string | null;
  };
  const tag = element.tagName?.toUpperCase();
  if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") return true;
  if (element.isContentEditable) return true;
  const contentEditable = element.getAttribute?.("contenteditable");
  return (
    contentEditable === "true" || contentEditable === "" || contentEditable === "plaintext-only"
  );
}

export function ownsOverlayKeyboard(target: EventTarget | null): boolean {
  return (
    typeof Element !== "undefined" &&
    target instanceof Element &&
    Boolean(target.closest(OVERLAY_OWNER_SELECTOR))
  );
}

export function hasOpenRadixOverlay(): boolean {
  return (
    typeof document !== "undefined" && Boolean(document.querySelector(OPEN_RADIX_OVERLAY_SELECTOR))
  );
}

export function hasOpenOverlaySurface(): boolean {
  return (
    typeof document !== "undefined" &&
    Boolean(document.querySelector(`${OPEN_RADIX_OVERLAY_SELECTOR}, [data-canvas-shortcuts="off"]`))
  );
}
