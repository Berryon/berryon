import { useAgentStore } from "@/stores/use-agent-store";
import { useAIStore } from "@/stores/use-ai-store";
import { useEffect, useRef } from "react";

/**
 * Consumes `currentPrompt` from the AI store on mount and fills it
 * into the chat panel composer, opening the panel to start an agent conversation.
 * Used when navigating from the home page input so the prompt carries over.
 */
export function AutoGenerateOnMount() {
  const consumed = useRef(false);

  const { currentPrompt, setCurrentPrompt } = useAIStore();
  const { openPanel, setComposerDraft } = useAgentStore();

  // biome-ignore lint/correctness/useExhaustiveDependencies: intentionally consumes the carried-over prompt once on mount
  useEffect(() => {
    if (consumed.current || !currentPrompt.trim()) return;
    consumed.current = true;

    const prompt = currentPrompt.trim();
    // Clear the store prompt so it doesn't fire again
    setCurrentPrompt("");

    // Fill prompt into chat composer and open panel
    setComposerDraft(prompt);
    openPanel();
  }, []); // eslint-disable-line react-hooks/exhaustive-deps -- intentionally runs once on mount

  return null;
}
