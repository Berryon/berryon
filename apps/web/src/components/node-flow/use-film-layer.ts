import { type RefObject, useEffect, useLayoutEffect, useRef } from "react";
import { isComposingKey } from "@/lib/ime-keyboard";
import { hasOpenRadixOverlay, isEditableKeyboardTarget } from "@/lib/overlay-keyboard";

const WORKSPACE = "[data-film-workspace]";

function lostFocus(target: EventTarget | null) {
  return target === document.body || target === document.documentElement || target === document;
}

export function useFilmLayer(
  open: boolean,
  { layer, onEscape }: { layer: RefObject<HTMLElement | null>; onEscape: () => void },
) {
  const escapeRef = useRef(onEscape);
  escapeRef.current = onEscape;
  const opener = useRef<HTMLElement | null>(null);

  useLayoutEffect(() => {
    const active = document.activeElement as HTMLElement | null;
    if (open) {
      opener.current = active;
      if (!isEditableKeyboardTarget(active))
        layer.current?.querySelector<HTMLElement>(WORKSPACE)?.focus({ preventScroll: true });
      return;
    }
    const target = opener.current;
    opener.current = null;
    if (target?.isConnected && (!active || active === document.body))
      target.focus({ preventScroll: true });
  }, [open, layer]);

  useEffect(() => {
    if (!open) return;
    const isEscape = (event: KeyboardEvent) =>
      event.key === "Escape" && !event.defaultPrevented && !event.repeat && !isComposingKey(event);
    const recover = (event: KeyboardEvent) => {
      if (!lostFocus(event.target) || hasOpenRadixOverlay()) return;
      event.stopPropagation();
      if (event.defaultPrevented || isComposingKey(event)) return;
      if (event.key === "Escape") {
        if (!event.repeat) escapeRef.current();
        return;
      }
      const workspace = layer.current?.querySelector<HTMLElement>(WORKSPACE);
      if (!workspace || event.key === "Tab") return;
      workspace.focus({ preventScroll: true });
      const { key, code, repeat, altKey, ctrlKey, metaKey, shiftKey } = event;
      const copy = new KeyboardEvent("keydown", {
        key,
        code,
        repeat,
        altKey,
        ctrlKey,
        metaKey,
        shiftKey,
        bubbles: true,
        cancelable: true,
      });
      if (!workspace.dispatchEvent(copy)) event.preventDefault();
    };
    const close = (event: KeyboardEvent) => {
      if (!isEscape(event) || hasOpenRadixOverlay()) return;
      if (!(event.target instanceof Node) || !layer.current?.contains(event.target)) return;
      event.preventDefault();
      escapeRef.current();
    };
    const guard = (event: Event) => {
      if (lostFocus(event.target)) event.stopPropagation();
    };
    window.addEventListener("keydown", recover, true);
    window.addEventListener("keydown", close);
    for (const type of ["copy", "cut", "paste"]) window.addEventListener(type, guard, true);
    return () => {
      window.removeEventListener("keydown", recover, true);
      window.removeEventListener("keydown", close);
      for (const type of ["copy", "cut", "paste"]) window.removeEventListener(type, guard, true);
    };
  }, [open, layer]);
}
