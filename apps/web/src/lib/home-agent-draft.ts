const KEY = "berryon:home-agent-draft";
export interface HomeAgentDraft {
  prompt: string;
  skill: { skillId: string; title: string } | null;
  referenceImages: string[];
}

export function readHomeAgentDraft(): HomeAgentDraft | null {
  try {
    const draft = JSON.parse(sessionStorage.getItem(KEY) ?? "null");
    if (!draft || typeof draft.prompt !== "string" || !Array.isArray(draft.referenceImages))
      return null;
    if (
      draft.skill &&
      (typeof draft.skill.skillId !== "string" || typeof draft.skill.title !== "string")
    )
      return null;
    return {
      prompt: draft.prompt,
      skill: draft.skill ?? null,
      referenceImages: draft.referenceImages.filter(
        (url: unknown) => typeof url === "string" && /^https?:\/\//.test(url),
      ),
    };
  } catch {
    return null;
  }
}
export function saveHomeAgentDraft(draft: HomeAgentDraft | null) {
  try {
    if (draft) sessionStorage.setItem(KEY, JSON.stringify(draft));
    else sessionStorage.removeItem(KEY);
  } catch {
    /* The visible draft is retained when storage is unavailable. */
  }
}
