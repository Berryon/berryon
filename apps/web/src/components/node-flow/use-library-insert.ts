import { useLayoutEffect, useReducer, useRef } from "react";
import { useTranslation } from "react-i18next";
import { useCopyAssetToCanvas } from "@/hooks/use-assets";
import { createLibraryInsert, type LibraryInsertScope } from "./library-insert";
import type { InsertNodeFlowLibraryMedia } from "./library-types";

export function useNodeFlowLibraryInsert({
  onInsert,
  ...scope
}: LibraryInsertScope & { onInsert: InsertNodeFlowLibraryMedia }) {
  const { t } = useTranslation("nodeFlow");
  const copy = useCopyAssetToCanvas({ quiet: true });
  const [, refresh] = useReducer((value: number) => value + 1, 0);
  const live = useRef({ copy: copy.mutateAsync, onInsert });
  live.current = { copy: copy.mutateAsync, onInsert };
  const controller = useRef<ReturnType<typeof createLibraryInsert> | null>(null);
  if (!controller.current)
    controller.current = createLibraryInsert({
      copy: (input) => live.current.copy(input),
      onInsert: (...args) => live.current.onInsert(...args),
      notify: refresh,
    });
  const insertion = controller.current;
  insertion.sync(scope);
  useLayoutEffect(() => {
    insertion.mount();
    return () => insertion.dispose();
  }, [insertion]);
  const state = insertion.snapshot();
  return {
    insert: insertion.insert,
    pendingId: state.pendingId,
    message: state.message ? t(state.message) : null,
  };
}
