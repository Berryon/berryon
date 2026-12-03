import { isOfficialSkillId } from "@repo/shared";
import { z } from "zod";
import { parseMarketingLaunchIntent } from "./marketing-launch-intent";
import { HOME_RESUME_QUERY } from "./routes";

const KEY = "berryon:home-agent-draft";
const taskFieldsSchema = z.object({
  phrases: z.record(z.string(), z.string()).optional(),
  skillId: z.string(),
  version: z.string(),
  values: z.record(z.string(), z.array(z.string()).max(32)),
});
export interface HomeAgentDraft {
  taskFields?: z.infer<typeof taskFieldsSchema>;
  referenceTypes?: Record<string, string>;
  launchIntent?: string;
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
      ...(typeof draft.launchIntent === "string" ? { launchIntent: draft.launchIntent } : {}),
      ...(taskFieldsSchema.safeParse(draft.taskFields).success
        ? { taskFields: draft.taskFields }
        : {}),
      ...(z.record(z.string(), z.string()).safeParse(draft.referenceTypes).success
        ? { referenceTypes: draft.referenceTypes }
        : {}),
      prompt: draft.prompt,
      skill: isOfficialSkillId(draft.skill?.skillId) ? draft.skill : null,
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

// Authentication returns to the original URL, even when this browser cannot save a draft.
export function resolveHomeLaunch(search: URLSearchParams, draft: HomeAgentDraft | null) {
  const encoded = search.get("intent");
  const intent = parseMarketingLaunchIntent(encoded);
  const resume = intent && search.get(HOME_RESUME_QUERY) === "1" && encoded === draft?.launchIntent;
  const fresh = resume ? null : intent;
  const blankComposer = fresh?.mode === "agent";
  return {
    fresh,
    launchIntent: intent && encoded ? encoded : undefined,
    generationIntent: intent,
    prompt: fresh?.prompt ?? (blankComposer ? "" : draft?.prompt),
    referenceImages: blankComposer ? [] : (draft?.referenceImages ?? []),
  };
}
