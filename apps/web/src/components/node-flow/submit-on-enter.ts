import { isComposingKey } from "@/lib/ime-keyboard";

interface EnterEvent {
  key: string;
  shiftKey: boolean;
  repeat: boolean;
  nativeEvent: KeyboardEvent;
  preventDefault: () => void;
}

export function submitOnEnter(event: EnterEvent, submit: () => void) {
  if (event.key !== "Enter" || event.shiftKey || isComposingKey(event.nativeEvent)) return;
  event.preventDefault();
  if (!event.repeat) submit();
}
