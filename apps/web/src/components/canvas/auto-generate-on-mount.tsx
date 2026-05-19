import type { RefImage } from "@/components/canvas/reference-image-row";
import { useGenerationHandlers } from "@/hooks/use-generation-handlers";
import { submitPendingGenerationDraft } from "@/lib/auto-generation-submit";
import { placeAndUploadCanvasImage } from "@/lib/canvas-upload-handler";
import {
  type PendingGenerationDraft,
  shouldAutoSubmitPendingGenerationDraft,
} from "@/lib/generation-params";
import {
  discardPendingGenerationDraft,
  takePendingGenerationDraft,
} from "@/lib/pending-generation-draft-storage";
import { useAIStore } from "@/stores/use-ai-store";
import { useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { useEditor } from "tldraw";

/**
 * Consumes home-page generation intent on mount. New quick-create projects
 * carry a full generation draft and submit it directly on the blank canvas.
 * Prompt-only fallbacks are restored into the canvas generation input, not
 * the agent chat panel.
 */
export function AutoGenerateOnMount() {
  const { setCurrentPrompt, pendingGenerationDraft, projectId, setPendingGenerationDraft } =
    useAIStore();

  useEffect(() => {
    if (pendingGenerationDraft || !projectId) return;
    const restoredDraft = takePendingGenerationDraft(projectId);
    if (!restoredDraft) return;
    logAutoGeneration("restored pending draft from sessionStorage", {
      projectId,
      promptLength: restoredDraft.prompt.length,
    });
    setPendingGenerationDraft(restoredDraft);
  }, [pendingGenerationDraft, projectId, setPendingGenerationDraft]);

  if (pendingGenerationDraft && projectId) {
    return (
      <PendingGenerationSubmitter
        draft={pendingGenerationDraft}
        projectId={projectId}
        restorePrompt={setCurrentPrompt}
      />
    );
  }

  return null;
}

function PendingGenerationSubmitter({
  draft,
  projectId,
  restorePrompt,
}: {
  draft: PendingGenerationDraft;
  projectId: string;
  restorePrompt: (prompt: string) => void;
}) {
  const phase = useRef<"idle" | "uploading" | "generated" | "restored">("idle");
  const editor = useEditor();
  const [prompt, setPrompt] = useState(draft.prompt);
  const [uploadedReference, setUploadedReference] = useState<RefImage | null>(null);
  const clearPendingGenerationDraft = useAIStore((state) => state.clearPendingGenerationDraft);
  const { handleGenerate } = useGenerationHandlers({
    selection: { type: "none" },
    prompt,
    setPrompt,
    manualRefImages: uploadedReference ? [uploadedReference] : [],
    generationParams: draft.params,
  });

  useEffect(() => {
    if (phase.current === "generated" || phase.current === "restored") return;
    if (!shouldAutoSubmitPendingGenerationDraft(draft)) {
      phase.current = "restored";
      logAutoGeneration("restoring pending draft into canvas prompt", {
        projectId,
        promptLength: draft.prompt.length,
      });
      discardPendingGenerationDraft(projectId);
      clearPendingGenerationDraft();
      restorePrompt(draft.prompt);
      return;
    }
    if (draft.referenceFile && !uploadedReference) {
      if (phase.current === "uploading") return;
      phase.current = "uploading";
      logAutoGeneration("uploading reference before pending draft submit", {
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
          clearPendingGenerationDraft();
          restorePrompt(draft.prompt);
          if (error instanceof Error) {
            toast.error(error.message);
          }
        });
      return;
    }

    phase.current = "generated";
    logAutoGeneration("submitting pending draft", {
      projectId,
      promptLength: draft.prompt.length,
    });
    discardPendingGenerationDraft(projectId);
    void submitPendingGenerationDraft({
      draft,
      clearPendingGenerationDraft,
      handleGenerate,
      restorePrompt,
    }).then((result) => {
      logAutoGeneration("pending draft submit finished", { result });
    });
  }, [
    clearPendingGenerationDraft,
    draft,
    editor,
    handleGenerate,
    projectId,
    restorePrompt,
    uploadedReference,
  ]);

  return null;
}

function logAutoGeneration(message: string, details?: Record<string, unknown>) {
  if (!import.meta.env.DEV) return;
  console.debug("[home-auto-generate]", message, details ?? {});
}
