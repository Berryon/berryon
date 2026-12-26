import type { AgentEffectSkillId } from "@repo/shared";

export const officialEffects = [
  ["photo-to-crayon", "Crayon", "Draw a subject with colored crayons."],
  ["photo-to-oil-painting", "Oil painting", "Paint a subject in oils."],
] as const satisfies readonly (readonly [AgentEffectSkillId, string, string])[];

export const chineseTitles: Record<AgentEffectSkillId, string> = {
  "photo-to-crayon": "蜡笔画",
  "photo-to-oil-painting": "油画",
};

const prompts: Record<AgentEffectSkillId, string> = {
  "photo-to-crayon":
    "Draw the subject with colored crayons on paper. Keep the composition of any reference.",
  "photo-to-oil-painting":
    "Paint the subject in oils with visible brush strokes. Keep the composition of any reference.",
};
export function getStyleRecipe(id: AgentEffectSkillId) {
  return {
    model: "gpt-image-2.6-flare",
    aspectRatio: "auto",
    promptSlug: id,
    prompt: prompts[id],
  } as const;
}

export function getStyleFraming(_id: AgentEffectSkillId): "fixed" | "source" | "prefer-source" {
  return "prefer-source";
}
export function getStyleCover(id: AgentEffectSkillId, title: string, zh: string) {
  return { styleRoute: `/${id}`, alt: { en: title, "zh-CN": zh } };
}
