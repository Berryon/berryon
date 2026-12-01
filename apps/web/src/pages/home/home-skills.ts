import { isAgentEffectSkillId } from "@repo/shared";
import { styleCollection } from "../../../marketing/data/style-collection";

export const homeSkills = styleCollection.filter((style) =>
  isAgentEffectSkillId(style.route.slice(1)),
);
