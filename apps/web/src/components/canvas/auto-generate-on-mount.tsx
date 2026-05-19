import type { RefImage } from "@/components/canvas/reference-image-row";
import { useGenerationHandlers } from "@/hooks/use-generation-handlers";
import { submitPendingGenerationDraft } from "@/lib/auto-generation-submit";
import { placeAndUploadCanvasImage } from "@/lib/canvas-upload-handler";
import {
  type PendingGenerationDraft,
  shouldAutoSubmitPendingGenerationDraft,
} from "@/lib/generation-params";
import { takePendingGenerationDraft } from "@/lib/pending-generation-draft-storage";
import { useAgentStore } from "@/stores/use-agent-store";
import { useAIStore } from "@/stores/use-ai-store";
import { useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { useEditor } from "tldraw";

/**
 * Consumes home-page generation intent on mount. New quick-create projects
 * carry a full generation draft and submit it directly on the blank canvas.
 * Older prompt-only entry points still fall back to opening the chat composer.
 */
export function AutoGenerateOnMount() {
  const consumed = useRef(false);

  const {
    currentPrompt,
    setCurrentPrompt,
    pendingGenerationDraft,
    projectId,
    setPendingGenerationDraft,
  } = useAIStore();
  const { openPanel, setComposerDraft } = useAgentStore();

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

  useEffect(() => {
    if (pendingGenerationDraft || !projectId) return;
    if (consumed.current || !currentPrompt.trim()) return;
    consumed.current = true;

    const prompt = currentPrompt.trim();
    // Clear the store prompt so it doesn't fire again
    setCurrentPrompt("");

    // Fill prompt into chat composer and open panel
    setComposerDraft(prompt);
    openPanel();
  }, [
    currentPrompt,
    openPanel,
    pendingGenerationDraft,
    projectId,
    setComposerDraft,
    setCurrentPrompt,
  ]);

  if (pendingGenerationDraft && projectId) {
    logAutoGeneration("submitting pending draft from store", {
      projectId,
      promptLength: pendingGenerationDraft.prompt.length,
    });
    return <PendingGenerationSubmitter draft={pendingGenerationDraft} />;
  }

  return null;
}

function PendingGenerationSubmitter({ draft }: { draft: PendingGenerationDraft }) {
  const phase = useRef<"idle" | "uploading" | "generated" | "opened">("idle");
  const editor = useEditor();
  const [prompt, setPrompt] = useState(draft.prompt);
  const [uploadedReference, setUploadedReference] = useState<RefImage | null>(null);
  const clearPendingGenerationDraft = useAIStore((state) => state.clearPendingGenerationDraft);
  const { openPanel, setComposerDraft } = useAgentStore();
  const { handleGenerate } = useGenerationHandlers({
    selection: { type: "none" },
    prompt,
    setPrompt,
    manualRefImages: uploadedReference ? [uploadedReference] : [],
    generationParams: draft.params,
  });

  useEffect(() => {
    if (phase.current === "generated" || phase.current === "opened") return;
    if (!shouldAutoSubmitPendingGenerationDraft(draft)) {
      phase.current = "opened";
      clearPendingGenerationDraft();
      setComposerDraft(draft.prompt);
      openPanel();
      return;
    }
    if (draft.referenceFile && !uploadedReference) {
      if (phase.current === "uploading") return;
      phase.current = "uploading";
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
          phase.current = "opened";
          clearPendingGenerationDraft();
          setComposerDraft(draft.prompt);
          openPanel();
          if (error instanceof Error) {
            toast.error(error.message);
          }
        });
      return;
    }

    phase.current = "generated";
    void submitPendingGenerationDraft({
      draft,
      clearPendingGenerationDraft,
      handleGenerate,
      setComposerDraft,
      openPanel,
    }).then((result) => {
      logAutoGeneration("pending draft submit finished", { result });
    });
  }, [
    clearPendingGenerationDraft,
    draft,
    editor,
    handleGenerate,
    openPanel,
    setComposerDraft,
    uploadedReference,
  ]);

  return null;
}

function logAutoGeneration(message: string, details?: Record<string, unknown>) {
  if (!import.meta.env.DEV) return;
  console.debug("[home-auto-generate]", message, details ?? {});
}
