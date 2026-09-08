import { type RefObject, useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";
import {
  createHomeComposerDocument,
  restoreHomeGenerationPreferences,
} from "@/lib/auto-generation-submit";
import { shouldAutoSubmitPendingGenerationDraft } from "@/lib/generation-params";
import {
  readPendingGenerationDraft,
  savePendingGenerationDraft,
} from "@/lib/pending-generation-draft-storage";
import type { ChatComposerEditorHandle } from "./chat-composer-editor";

// Runs only after chat history AND the canvas have hydrated. Both entrypoints then
// use the same sender, including optimistic messages and complete failure restore.
export function useHomeGenerationDraft({
  projectId,
  disabled,
  composer,
  onSend,
  onInitialDraftHandled,
}: {
  projectId: string | null;
  disabled: boolean;
  composer: RefObject<ChatComposerEditorHandle | null>;
  onSend: () => Promise<void>;
  onInitialDraftHandled?: () => void;
}) {
  const loaded = useRef(false);
  const [autoSubmit, setAutoSubmit] = useState(false);
  const { t } = useTranslation(["canvas", "projects"]);
  useEffect(() => {
    if (loaded.current || disabled || !projectId || !composer.current?.getDocument()) return;
    loaded.current = true;
    const draft = readPendingGenerationDraft(projectId);
    if (draft && (draft.autoSubmit !== false || !composer.current.getDocument()?.content.length)) {
      restoreHomeGenerationPreferences(projectId, draft);
      composer.current.restore(
        createHomeComposerDocument(draft, (index) =>
          t("canvas:chat.referenceMentionLabel", { index }),
        ),
      );
      // A reload while the request is in flight restores the draft without spending again.
      const persisted = savePendingGenerationDraft(projectId, { ...draft, autoSubmit: false });
      if (!persisted) toast.error(t("projects:home.draftSaveFailed"));
      setAutoSubmit(
        persisted && draft.autoSubmit !== false && shouldAutoSubmitPendingGenerationDraft(draft),
      );
    }
    onInitialDraftHandled?.();
  }, [composer, disabled, onInitialDraftHandled, projectId, t]);

  useEffect(() => {
    if (!autoSubmit || disabled) return;
    setAutoSubmit(false);
    void onSend();
  }, [autoSubmit, disabled, onSend]);
}
