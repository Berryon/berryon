import {
  AGENT_EFFECT_SKILL_IDS,
  type AgentEffectSkillId,
  aiModelSchema,
  aspectRatioSchema,
  getImageModelConfig,
  isAgentEffectSkillId,
  type LegacySkillSnapshot,
  type StyleSkillDefinition,
  styleSkillInputs,
} from "@repo/shared";

const chineseTitles: Record<AgentEffectSkillId, string> = {
  "photo-to-crayon": "粉彩蜡笔",
  "photo-to-oil-painting": "油画笔触",
  "cut-paper-collage-maker": "极简拼贴",
  "photo-to-illustration": "手绘插画",
  "photo-to-anime": "动漫电影感",
  "ai-claymation-filter": "手捏黏土",
  "ai-vintage-poster-maker": "复古印刷",
  "retro-geometric-poster-maker": "复古几何海报",
  "big-head-photo-maker": "大头娃娃照片",
  "photo-to-comic": "欧美漫画",
  "clumsy-scribble-generator": "笨拙涂鸦",
  "ai-risograph-generator": "荧光孔版印刷",
  "ai-cyanotype-generator": "蓝晒印相",
  "ai-stipple-generator": "墨点点绘",
  "ai-woodcut-generator": "木刻版画",
  "ai-etching-generator": "凹版蚀刻",
  "ai-linocut-generator": "橡胶版画",
  "ai-silkscreen-generator": "丝网印刷",
  "ai-future-art-generator": "未来技术风",
  "game-camera": "游戏相机",
  "ai-80s-style": "1980 年代影楼",
  "retro-duotone-print": "复古双色胶印",
  "swiss-experimental-grid": "瑞士实验网格",
  "afro-boho-pattern": "非洲波西米亚纹样",
  "liquid-glassmorphism": "液态玻璃拟态",
  "punk-zine": "朋克剪贴",
};
export function normalizeStyleSnapshot(snapshot: LegacySkillSnapshot): StyleSkillDefinition {
  const { id, title, recipe } = snapshot;
  if (!isAgentEffectSkillId(id)) throw new Error(`Unknown legacy effect: ${id}`);
  const zh = chineseTitles[id];
  const model = aiModelSchema.parse(recipe.model);
  const inputs = styleSkillInputs(id);
  const required = inputs[0]!.min === 1;
  let framing: "fixed" | "source" | "prefer-source" = "prefer-source";
  if (id === "retro-geometric-poster-maker") framing = "fixed";
  if (id === "big-head-photo-maker") framing = "source";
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
    cover:
      id === "game-camera"
        ? {
            assetKey: "/game-camera/mountain-hiker-after.webp",
            alt: { en: title, "zh-CN": zh },
            crop: "cover" as const,
          }
        : { styleRoute: `/${id}`, alt: { en: title, "zh-CN": zh } },
    samples: [],
    recommended: false,
    order: AGENT_EFFECT_SKILL_IDS.indexOf(id),
  };
}
