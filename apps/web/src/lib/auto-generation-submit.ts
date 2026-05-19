import type { PendingGenerationDraft } from "./generation-params";

export async function submitPendingGenerationDraft({
  draft,
  clearPendingGenerationDraft,
  handleGenerate,
  restorePrompt,
}: {
  draft: Pick<PendingGenerationDraft, "prompt">;
  clearPendingGenerationDraft: () => void;
  handleGenerate: () => Promise<boolean>;
  restorePrompt: (prompt: string) => void;
}): Promise<"submitted" | "restored"> {
  clearPendingGenerationDraft();
  const submitted = await handleGenerate();
  if (submitted) return "submitted";

  restorePrompt(draft.prompt);
  return "restored";
}
