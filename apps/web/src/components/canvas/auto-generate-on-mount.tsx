import type { RefImage } from "@/components/canvas/reference-image-row";
import { useGenerationHandlers } from "@/hooks/use-generation-handlers";
import { submitPendingGenerationDraft } from "@/lib/auto-generation-submit";
import { placeAndUploadCanvasImage } from "@/lib/canvas-upload-handler";
import {
  type PendingGenerationDraft,
  shouldAutoSubmitPendingGenerationDraft,
} from "@/lib/generation-params";
import { logHomeGenerationHandoff } from "@/lib/home-generation-handoff-debug";
import {
  discardPendingGenerationDraft,
  takePendingGenerationDraft,
} from "@/lib/pending-generation-draft-storage";
import { useAIStore } from "@/stores/use-ai-store";
import { useCallback, useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { useEditor } from "tldraw";

/**
 * Consumes home-page generation intent on mount. New quick-create projects
 * carry a full generation draft and submit it directly on the blank canvas.
 * Prompt-only fallbacks are restored into the canvas generation input, not
 * the agent chat panel.
 */
export function AutoGenerateOnMount() {
  const { setCurrentPrompt, projectId } = useAIStore();
  const [draft, setDraft] = useState<PendingGenerationDraft | null>(null);
  const consumedProjectId = useRef<string | null>(null);

  useEffect(() => {
    logHomeGenerationHandoff("canvas.autoMount.effect", {
      consumedProjectId: consumedProjectId.current,
      hasLocalDraft: Boolean(draft),
      projectId,
    });
    if (!projectId) {
      logHomeGenerationHandoff("canvas.autoMount.noProjectId", {});
      return;
    }
    if (draft) {
      logHomeGenerationHandoff("canvas.autoMount.localDraftAlreadyLoaded", {
        projectId,
        promptLength: draft.prompt.length,
      });
      return;
    }
    if (consumedProjectId.current === projectId) {
      logHomeGenerationHandoff("canvas.autoMount.alreadyConsumedProject", { projectId });
      return;
    }
    const restoredDraft = takePendingGenerationDraft(projectId);
    if (!restoredDraft) {
      logHomeGenerationHandoff("canvas.autoMount.noStoredDraft", { projectId });
      return;
    }
    consumedProjectId.current = projectId;
    logHomeGenerationHandoff("canvas.autoMount.restoredDraft", {
      mediaMode: restoredDraft.params.mediaMode,
      projectId,
      promptLength: restoredDraft.prompt.length,
      recipeInputKind: restoredDraft.recipe?.inputKind ?? null,
    });
    setDraft(restoredDraft);
  }, [draft, projectId]);

  const handleDone = useCallback(() => {
    setDraft(null);
  }, []);

  if (draft && projectId) {
    return (
      <PendingGenerationSubmitter
        draft={draft}
        onDone={handleDone}
        projectId={projectId}
        restorePrompt={setCurrentPrompt}
      />
    );
  }

  return null;
}

function PendingGenerationSubmitter({
  draft,
  onDone,
  projectId,
  restorePrompt,
}: {
  draft: PendingGenerationDraft;
  onDone: () => void;
  projectId: string;
  restorePrompt: (prompt: string) => void;
}) {
  const phase = useRef<"idle" | "uploading" | "generated" | "restored">("idle");
  const editor = useEditor();
  const [prompt, setPrompt] = useState(draft.prompt);
  const [uploadedReference, setUploadedReference] = useState<RefImage | null>(null);
  const { handleGenerate } = useGenerationHandlers({
    selection: { type: "none" },
    prompt,
    setPrompt,
    manualRefImages: uploadedReference ? [uploadedReference] : [],
    generationParams: draft.params,
  });

  useEffect(() => {
    logHomeGenerationHandoff("canvas.submitter.effect", {
      mediaMode: draft.params.mediaMode,
      phase: phase.current,
      projectId,
      promptLength: draft.prompt.length,
      recipeInputKind: draft.recipe?.inputKind ?? null,
    });
    if (phase.current === "generated" || phase.current === "restored") {
      logHomeGenerationHandoff("canvas.submitter.phaseAlreadyDone", {
        phase: phase.current,
        projectId,
      });
      return;
    }
    if (!shouldAutoSubmitPendingGenerationDraft(draft)) {
      phase.current = "restored";
      logHomeGenerationHandoff("canvas.submitter.restorePrompt", {
        projectId,
        promptLength: draft.prompt.length,
        recipeInputKind: draft.recipe?.inputKind ?? null,
      });
      discardPendingGenerationDraft(projectId);
      restorePrompt(draft.prompt);
      onDone();
      return;
    }
    if (draft.referenceFile && !uploadedReference) {
      if (phase.current === "uploading") return;
      phase.current = "uploading";
      logHomeGenerationHandoff("canvas.submitter.uploadReference", {
        projectId,
        promptLength: draft.prompt.length,
      });
      const point = editor.getViewportPageBounds().center;

      void placeAndUploadCanvasImage(editor, draft.referenceFile, point)
        .then((uploaded) => {
          setUploadedReference({
            id: `home-upload-${uploaded.imageId}`,
            src: uploaded.r2Url,
            locked: false,
          });
          phase.current = "idle";
        })
        .catch((error) => {
          phase.current = "restored";
          discardPendingGenerationDraft(projectId);
          restorePrompt(draft.prompt);
          onDone();
          if (error instanceof Error) {
            toast.error(error.message);
          }
        });
      return;
    }

    phase.current = "generated";
    logHomeGenerationHandoff("canvas.submitter.submitDraft", {
      mediaMode: draft.params.mediaMode,
      projectId,
      promptLength: draft.prompt.length,
    });
    discardPendingGenerationDraft(projectId);
    void submitPendingGenerationDraft({
      draft,
      handleGenerate,
      restorePrompt,
    }).then((result) => {
      logHomeGenerationHandoff("canvas.submitter.submitFinished", { projectId, result });
      onDone();
    });
  }, [draft, editor, handleGenerate, onDone, projectId, restorePrompt, uploadedReference]);

  return null;
}
