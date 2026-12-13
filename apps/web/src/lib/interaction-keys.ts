import { isComposingKey } from "./ime-keyboard";
import { hasOpenRadixOverlay, ownsOverlayKeyboard } from "./overlay-keyboard";

// Studio listens in capture, before a dialog can prevent Escape or receive focus.
export function shouldDeferImageToolKey(event: KeyboardEvent): boolean {
  if (event.defaultPrevented || isComposingKey(event) || hasOpenRadixOverlay()) return true;
  return [event.target, document.activeElement].some(
    (target) =>
      ownsOverlayKeyboard(target) ||
      (target instanceof Element && !!target.closest("[data-radix-popper-content-wrapper]")),
  );
}
