import type { RefImage } from "@/components/canvas/reference-image-row";
import { uploadReferenceImageFile } from "@/components/canvas/reference-image-upload";
import { useGenerationHandlers } from "@/hooks/use-generation-handlers";
import { submitPendingGenerationDraft } from "@/lib/auto-generation-submit";
import {
  type PendingGenerationDraft,
  shouldAutoSubmitPendingGenerationDraft,
} from "@/lib/generation-params";
import {
  discardPendingGenerationDraft,
  takePendingGenerationDraft,
} from "@/lib/pending-generation-draft-storage";
import { takePendingGenerationReferenceFiles } from "@/lib/pending-generation-reference-files";
import { useAIStore } from "@/stores/use-ai-store";
import { useCallback, useEffect, useRef, useState } from "react";
import { toast } from "sonner";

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
    if (!projectId || draft || consumedProjectId.current === projectId) return;
    const restoredDraft = takePendingGenerationDraft(projectId);
    if (!restoredDraft) return;
    const referenceFiles = takePendingGenerationReferenceFiles(projectId);
    const draftWithReferences =
      referenceFiles.length > 0 ? { ...restoredDraft, referenceFiles } : restoredDraft;
    consumedProjectId.current = projectId;
    logAutoGeneration("restored pending draft from sessionStorage", {
      projectId,
      promptLength: draftWithReferences.prompt.length,
      referenceCount: draftWithReferences.referenceFiles?.length ?? 0,
    });
    setDraft(draftWithReferences);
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
  const [prompt, setPrompt] = useState(draft.prompt);
  const [uploadedReferences, setUploadedReferences] = useState<RefImage[]>([]);
  const { handleGenerate } = useGenerationHandlers({
    selection: { type: "none" },
    prompt,
    setPrompt,
    manualRefImages: uploadedReferences,
    generationParams: draft.params,
  });

  useEffect(() => {
    if (phase.current === "generated" || phase.current === "restored") return;
    const referenceFiles = draft.referenceFiles ?? [];
    if (!shouldAutoSubmitPendingGenerationDraft(draft)) {
      phase.current = "restored";
      logAutoGeneration("restoring pending draft into canvas prompt", {
        projectId,
        promptLength: draft.prompt.length,
      });
      discardPendingGenerationDraft(projectId);
      restorePrompt(draft.prompt);
      onDone();
      return;
    }
    if (referenceFiles.length > 0 && uploadedReferences.length < referenceFiles.length) {
      if (phase.current === "uploading") return;
      phase.current = "uploading";
      logAutoGeneration("uploading reference before pending draft submit", {
        projectId,
        promptLength: draft.prompt.length,
        referenceCount: referenceFiles.length,
      });

      void uploadPendingReferenceFiles(projectId, referenceFiles)
        .then((refs) => {
          setUploadedReferences(refs);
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
    logAutoGeneration("submitting pending draft", {
      projectId,
      promptLength: draft.prompt.length,
    });
    discardPendingGenerationDraft(projectId);
    void submitPendingGenerationDraft({
      draft,
      handleGenerate,
      restorePrompt,
    }).then((result) => {
      logAutoGeneration("pending draft submit finished", { result });
      onDone();
    });
  }, [draft, handleGenerate, onDone, projectId, restorePrompt, uploadedReferences.length]);

  return null;
}

async function uploadPendingReferenceFiles(projectId: string, files: File[]) {
  const refs: RefImage[] = [];

  for (const [index, file] of files.entries()) {
    const uploaded = await uploadReferenceImageFile({ projectId, file });
    refs.push({
      id: `home-upload-${uploaded.id}-${index}`,
      src: uploaded.r2Url,
      locked: false,
      uploadedSrc: uploaded.r2Url,
      status: "ready",
    });
  }

  return refs;
}

function logAutoGeneration(message: string, details?: Record<string, unknown>) {
  if (!import.meta.env.DEV) return;
  console.debug("[home-auto-generate]", message, details ?? {});
}
