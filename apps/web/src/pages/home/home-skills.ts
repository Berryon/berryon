import { isAgentEffectSkillId } from "@repo/shared";
import { styleCollection } from "../../../marketing/data/style-cards";

export const homeSkills = styleCollection.filter((style) =>
  isAgentEffectSkillId(style.route.slice(1)),
);
