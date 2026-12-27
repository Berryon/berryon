import {
  AGENT_EFFECT_SKILL_IDS,
  aiModelSchema,
  aspectRatioSchema,
  getImageModelConfig,
  isAgentEffectSkillId,
  type LegacySkillSnapshot,
  type StyleSkillDefinition,
  styleSkillInputs,
} from "@repo/shared";

import { chineseTitles, getStyleCover, getStyleFraming } from "./style-catalog";
export function normalizeStyleSnapshot(snapshot: LegacySkillSnapshot): StyleSkillDefinition {
  const { id, title, recipe } = snapshot;
  if (!isAgentEffectSkillId(id)) throw new Error(`Unknown legacy effect: ${id}`);
  const zh = chineseTitles[id];
  const model = aiModelSchema.parse(recipe.model);
  const inputs = styleSkillInputs(id);
  const required = inputs[0]!.min === 1;
  const framing = getStyleFraming(id);
  const placeholders: Record<string, { en: string; "zh-CN": string }> = {};
  if (required) placeholders.photo = { en: "my photo", "zh-CN": "我的照片" };
  else placeholders.subject = { en: "…", "zh-CN": "…" };
  return {
    ...snapshot,
    snapshotVersion: 2,
    category: "style",
    inputs,
    slots: [
      {
        key: "image",
        name: { en: "Image", "zh-CN": "图片" },
        count: 1,
        generation: {
          operation: "image_generate",
          model,
          aspectRatio: aspectRatioSchema.parse(recipe.aspectRatio),
          imageSize: "1K",
          framing,
          ...(getImageModelConfig(model).supportsQuality && { quality: "medium" as const }),
        },
        promptTemplate: recipe.prompt,
        inputRoles: required ? ["photo"] : ["photo.*", "subject"],
        dependsOn: [],
      },
    ],
    taskDraft: {
      revision: 1,
      template: required
        ? { en: `Apply ${title} to {{photo}}`, "zh-CN": `把{{photo}}处理成${zh}` }
        : { en: `Create a ${title} image of {{subject}}`, "zh-CN": `用${zh}创作一张{{subject}}` },
      placeholders,
    },
    cover: getStyleCover(id, title, zh),
    samples: [],
    recommended: false,
    order: AGENT_EFFECT_SKILL_IDS.indexOf(id),
  };
}
