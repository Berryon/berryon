import { type RefObject, useEffect, useRef } from "react";
import { type ComposerPinAttrs, useComposerPins } from "@/stores/use-composer-pins";
import type { ChatComposerEditorHandle } from "./chat-composer-editor";

/**
 * Connects canvas pin markers to the composer. The composer document owns the pins; the canvas
 * reads this mirror and edits pins only through the registered commands.
 */
export function useComposerPinBridge(
  editorRef: RefObject<ChatComposerEditorHandle | null>,
  pins: ComposerPinAttrs[],
  enabled: boolean,
  onSubmit?: () => void,
) {
  const onSubmitRef = useRef(onSubmit);
  onSubmitRef.current = onSubmit;

  useEffect(() => {
    useComposerPins.getState().setPins(enabled ? pins : []);
  }, [enabled, pins]);

  useEffect(() => {
    if (!enabled) return;
    const store = useComposerPins.getState();
    store.registerCommands({
      insert: (pin) => editorRef.current?.insert(pin),
      update: (pinId, patch) => editorRef.current?.update(pinId, patch),
      remove: (pinId) => editorRef.current?.remove(pinId),
      submit: () => onSubmitRef.current?.(),
    });
    return () => {
      useComposerPins.getState().registerCommands(null);
      useComposerPins.getState().setPinMode(null);
    };
  }, [editorRef, enabled]);
}
