import type { RefImage } from "@/components/canvas/reference-image-row";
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
import { useAgentStore } from "@/stores/use-agent-store";
import { useAIStore } from "@/stores/use-ai-store";
import { useCallback, useEffect, useRef, useState } from "react";

/**
 * Consumes home-page generation intent on mount. New quick-create projects
 * carry a full generation draft and submit it directly on the blank canvas.
 * Prompt-only fallbacks are restored into the Agent composer.
 */
export function AutoGenerateOnMount({
  onInitialDraftHandled,
}: {
  onInitialDraftHandled?: () => void;
}) {
  const projectId = useAIStore((state) => state.projectId);
  const restorePrompt = useAgentStore((state) => state.setComposerDraft);
  const [draft, setDraft] = useState<PendingGenerationDraft | null>(null);
  const consumedProjectId = useRef<string | null>(null);

  useEffect(() => {
    if (!projectId || draft || consumedProjectId.current === projectId) return;
    const restoredDraft = takePendingGenerationDraft(projectId);
    if (!restoredDraft) {
      onInitialDraftHandled?.();
      return;
    }
    consumedProjectId.current = projectId;
    logAutoGeneration("restored pending draft from sessionStorage", {
      projectId,
      promptLength: restoredDraft.prompt.length,
      referenceCount: restoredDraft.referenceImages?.length ?? 0,
    });
    setDraft(restoredDraft);
  }, [draft, onInitialDraftHandled, projectId]);

  const handleDone = useCallback(() => {
    setDraft(null);
    onInitialDraftHandled?.();
  }, [onInitialDraftHandled]);

  if (draft && projectId) {
    return (
      <PendingGenerationSubmitter
        draft={draft}
        onDone={handleDone}
        projectId={projectId}
        restorePrompt={restorePrompt}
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
  const phase = useRef<"idle" | "generated" | "restored">("idle");
  const [prompt, setPrompt] = useState(draft.prompt);
  const [uploadedReferences] = useState<RefImage[]>(() =>
    createReadyReferenceImages(draft.referenceImages ?? []),
  );
  const { handleGenerate } = useGenerationHandlers({
    selection: { type: "none" },
    prompt,
    setPrompt,
    manualRefImages: uploadedReferences,
    orderedRefImages: undefined,
    generationParams: draft.params,
  });

  useEffect(() => {
    if (phase.current === "generated" || phase.current === "restored") return;
    if (!shouldAutoSubmitPendingGenerationDraft(draft)) {
      phase.current = "restored";
      logAutoGeneration("restoring pending draft into Agent composer", {
        projectId,
        promptLength: draft.prompt.length,
      });
      discardPendingGenerationDraft(projectId);
      restorePrompt(draft.prompt);
      onDone();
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
  }, [draft, handleGenerate, onDone, projectId, restorePrompt]);

  return null;
}

function createReadyReferenceImages(urls: readonly string[]) {
  return urls.map(
    (url, index): RefImage => ({
      id: `home-uploaded-url-${index}`,
      src: url,
      locked: false,
      uploadedSrc: url,
      status: "ready",
    }),
  );
}

function logAutoGeneration(message: string, details?: Record<string, unknown>) {
  if (!import.meta.env.DEV) return;
  console.debug("[home-auto-generate]", message, details ?? {});
}
