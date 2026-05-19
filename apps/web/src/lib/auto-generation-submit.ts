import type { PendingGenerationDraft } from "./generation-params";

export async function submitPendingGenerationDraft({
  draft,
  handleGenerate,
  restorePrompt,
}: {
  draft: Pick<PendingGenerationDraft, "prompt">;
  handleGenerate: () => Promise<boolean>;
  restorePrompt: (prompt: string) => void;
}): Promise<"submitted" | "restored"> {
  const submitted = await handleGenerate();
  if (submitted) return "submitted";

  restorePrompt(draft.prompt);
  return "restored";
}
