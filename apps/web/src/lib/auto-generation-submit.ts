import type { PendingGenerationDraft } from "./generation-params";
import { logHomeGenerationHandoff } from "./home-generation-handoff-debug";

export async function submitPendingGenerationDraft({
  draft,
  handleGenerate,
  restorePrompt,
}: {
  draft: Pick<PendingGenerationDraft, "prompt">;
  handleGenerate: () => Promise<boolean>;
  restorePrompt: (prompt: string) => void;
}): Promise<"submitted" | "restored"> {
  logHomeGenerationHandoff("submitHelper.start", { promptLength: draft.prompt.length });
  const submitted = await handleGenerate();
  logHomeGenerationHandoff("submitHelper.handleGenerateResult", { submitted });
  if (submitted) return "submitted";

  logHomeGenerationHandoff("submitHelper.restorePrompt", { promptLength: draft.prompt.length });
  restorePrompt(draft.prompt);
  return "restored";
}
