import { useGenerationHandlers } from "@/hooks/use-generation-handlers";
import {
  type PendingGenerationDraft,
  shouldAutoSubmitPendingGenerationDraft,
} from "@/lib/generation-params";
import { useAgentStore } from "@/stores/use-agent-store";
import { useAIStore } from "@/stores/use-ai-store";
import { useEffect, useRef, useState } from "react";

/**
 * Consumes home-page generation intent on mount. New quick-create projects
 * carry a full generation draft and submit it directly on the blank canvas.
 * Older prompt-only entry points still fall back to opening the chat composer.
 */
export function AutoGenerateOnMount() {
  const consumed = useRef(false);

  const { currentPrompt, setCurrentPrompt, pendingGenerationDraft, projectId } = useAIStore();
  const { openPanel, setComposerDraft } = useAgentStore();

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
    return <PendingGenerationSubmitter draft={pendingGenerationDraft} />;
  }

  return null;
}

function PendingGenerationSubmitter({ draft }: { draft: PendingGenerationDraft }) {
  const consumed = useRef(false);
  const [prompt, setPrompt] = useState(draft.prompt);
  const clearPendingGenerationDraft = useAIStore((state) => state.clearPendingGenerationDraft);
  const { openPanel, setComposerDraft } = useAgentStore();
  const { handleGenerate } = useGenerationHandlers({
    selection: { type: "none" },
    prompt,
    setPrompt,
    manualRefImages: [],
    generationParams: draft.params,
  });

  useEffect(() => {
    if (consumed.current) return;
    consumed.current = true;
    clearPendingGenerationDraft();
    if (!shouldAutoSubmitPendingGenerationDraft(draft)) {
      setComposerDraft(draft.prompt);
      openPanel();
      return;
    }
    void handleGenerate();
  }, [clearPendingGenerationDraft, draft, handleGenerate, openPanel, setComposerDraft]);

  return null;
}
