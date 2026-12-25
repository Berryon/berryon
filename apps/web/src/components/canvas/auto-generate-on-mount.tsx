import { type RefObject, useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";
import {
  createHomeComposerDocument,
  restoreHomeGenerationPreferences,
  shouldRestoreQuotedSubmission,
} from "@/lib/auto-generation-submit";
import { shouldAutoSubmitPendingGenerationDraft } from "@/lib/generation-params";
import {
  discardPendingGenerationDraft,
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
  const [queuedProject, setQueuedProject] = useState<string | null>(null);
  const { t } = useTranslation(["canvas", "projects"]);
  useEffect(() => {
    const current = composer.current?.getDocument();
    if (loaded.current || disabled || !projectId || !current || !composer.current) return;
    loaded.current = true;
    const draft = readPendingGenerationDraft(projectId);
    const recover = draft && shouldRestoreQuotedSubmission(draft, current);
    if (draft && (recover || draft.autoSubmit !== false || !current.content.length)) {
      restoreHomeGenerationPreferences(projectId, draft);
      composer.current.restore(
        createHomeComposerDocument(draft, (index) =>
          t("canvas:chat.referenceMentionLabel", { index }),
        ),
      );
      if (
        (recover || draft.autoSubmit !== false) &&
        shouldAutoSubmitPendingGenerationDraft(draft)
      ) {
        setQueuedProject(projectId);
      } else if (draft.skill && !draft.homeSubmission) {
        discardPendingGenerationDraft(projectId);
        composer.current.focus("end");
      }
    }
    onInitialDraftHandled?.();
  }, [composer, disabled, onInitialDraftHandled, projectId, t]);

  useEffect(() => {
    if (!queuedProject || queuedProject !== projectId || disabled) return;
    setQueuedProject(null);
    const draft = readPendingGenerationDraft(projectId);
    if (!draft) return;
    if (
      !savePendingGenerationDraft(projectId, {
        ...draft,
        autoSubmit: false,
      })
    ) {
      toast.error(t("projects:home.draftSaveFailed"));
      return;
    }
    void onSend();
  }, [queuedProject, projectId, disabled, onSend, t]);
}
