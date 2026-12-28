import { useEffect, useRef } from "react";
import { isComposingKey } from "@/lib/ime-keyboard";
import { isNodeFlowShortcutTarget } from "@/lib/node-flow-keys";
import { hasOpenRadixOverlay, ownsOverlayKeyboard } from "@/lib/overlay-keyboard";

export type NodeFlowShellCommand =
  | "toggle-agent"
  | "save"
  | "search"
  | "select"
  | "hand"
  | "fit"
  | "actual-size"
  | "shortcuts";

export function getNodeFlowShellCommand(
  event: Pick<KeyboardEvent, "key" | "code" | "metaKey" | "ctrlKey" | "altKey" | "shiftKey">,
): NodeFlowShellCommand | null {
  if (event.altKey) return null;
  const modifier = event.metaKey || event.ctrlKey;
  const key = event.key.toLowerCase();
  if (modifier) {
    if (event.shiftKey) return null;
    if (key === "/" || event.code === "Slash") return "toggle-agent";
    if (key === "s") return "save";
    if (key === "f") return "search";
    return key === "0" ? "actual-size" : null;
  }
  if (event.key === "?") return "shortcuts";
  if (event.shiftKey) return event.code === "Digit1" ? "fit" : null;
  if (key === "v") return "select";
  return key === "h" ? "hand" : null;
}

export function useNodeFlowShellShortcuts(run: (command: NodeFlowShellCommand) => void) {
  const live = useRef(run);
  live.current = run;
  useEffect(() => {
    const keydown = (event: KeyboardEvent) => {
      if (event.defaultPrevented || event.repeat || isComposingKey(event)) return;
      const command = getNodeFlowShellCommand(event);
      if (!command) return;
      const whileTyping = command === "toggle-agent" || command === "save";
      if (whileTyping ? hasOpenRadixOverlay() : !canRunFromCanvas(event.target)) return;
      event.preventDefault();
      live.current(command);
    };
    window.addEventListener("keydown", keydown);
    return () => window.removeEventListener("keydown", keydown);
  }, []);
}

function canRunFromCanvas(target: EventTarget | null) {
  return isNodeFlowShortcutTarget(target) && !ownsOverlayKeyboard(target) && !hasOpenRadixOverlay();
}
