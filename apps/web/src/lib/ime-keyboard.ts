export function isComposingKey(event: Pick<KeyboardEvent, "isComposing" | "keyCode">) {
  return event.isComposing || event.keyCode === 229;
}

/** Radix handles Escape in document capture, before input keydown handlers. */
export function guardCompositionEscape(onEscape?: (event: KeyboardEvent) => void) {
  return (event: KeyboardEvent) => {
    if (isComposingKey(event)) event.preventDefault();
    else onEscape?.(event);
  };
}
