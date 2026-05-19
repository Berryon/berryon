import type { PendingGenerationDraft } from "./generation-params";

export async function submitPendingGenerationDraft({
  draft,
  clearPendingGenerationDraft,
  handleGenerate,
  setComposerDraft,
  openPanel,
}: {
  draft: Pick<PendingGenerationDraft, "prompt">;
  clearPendingGenerationDraft: () => void;
  handleGenerate: () => Promise<boolean>;
  setComposerDraft: (prompt: string) => void;
  openPanel: () => void;
}): Promise<"submitted" | "opened"> {
  clearPendingGenerationDraft();
  const submitted = await handleGenerate();
  if (submitted) return "submitted";

  setComposerDraft(draft.prompt);
  openPanel();
  return "opened";
}
