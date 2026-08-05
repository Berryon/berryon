import type { AgentSkillMetadata } from "@repo/shared";
import type { AgentSystemBlock } from "../../lib/agent-model/types";
import {
  type ProductSkillDefinition,
  getProductSkillDefinition,
  getProductSkillMetadata,
  productSkillRegistry,
} from "./skill-registry";

type ProductSkillRouteKind = "explicit" | "inferred" | "needs_choice" | "none";

export type ProductSkillRouteResult = {
  kind: ProductSkillRouteKind;
  confidence: number;
  skill?: ProductSkillDefinition;
  candidates: AgentSkillMetadata[];
  reason?: string;
};

type RouteProductSkillInput = {
  message: string;
  selectedSkillId?: string;
  skills?: readonly ProductSkillDefinition[];
};

const INFERENCE_THRESHOLD = 0.8;

export function routeProductSkill({
  message,
  selectedSkillId,
  skills = productSkillRegistry,
}: RouteProductSkillInput): ProductSkillRouteResult {
  if (selectedSkillId) {
    const skill = getProductSkillDefinition(selectedSkillId, skills);
    if (skill) {
      return { kind: "explicit", confidence: 1, skill, candidates: [toMetadata(skill)] };
    }
    return {
      kind: "needs_choice",
      confidence: 0,
      candidates: getProductSkillMetadata([...skills]),
      reason: "unknown_selected_skill",
    };
  }

  const normalizedMessage = message.toLowerCase();
  if (hasNoGenerationInstruction(normalizedMessage)) {
    return { kind: "none", confidence: 0, candidates: [] };
  }

  const scored = skills
    .map((skill) => ({ skill, confidence: scoreSkill(skill.id, normalizedMessage) }))
    .sort((a, b) => b.confidence - a.confidence);
  const best = scored[0];
  const second = scored[1];
  if (
    best &&
    best.confidence >= INFERENCE_THRESHOLD &&
    best.confidence - (second?.confidence ?? 0) >= 0.2
  ) {
    return {
      kind: "inferred",
      confidence: best.confidence,
      skill: best.skill,
      candidates: [toMetadata(best.skill)],
    };
  }

  return { kind: "none", confidence: 0, candidates: [] };
}

export function filterToolsForSkill<T extends { name: string }>(
  tools: readonly T[],
  skill: ProductSkillDefinition | undefined,
): T[] {
  if (!skill) return [...tools];
  const allowed = new Set(skill.allowedTools);
  return tools.filter((tool) => allowed.has(tool.name));
}

export function buildProductSkillSystemBlock(
  routeResult: ProductSkillRouteResult,
): AgentSystemBlock | null {
  if (routeResult.kind !== "explicit" && routeResult.kind !== "inferred") return null;
  if (!routeResult.skill) return null;

  const skill = routeResult.skill;
  return {
    text: [
      "## Product Skill",
      `- id: ${skill.id}`,
      `- title: ${skill.title}`,
      `- route: ${routeResult.kind}`,
      `- confidence: ${routeResult.confidence}`,
      `- allowed tools: ${skill.allowedTools.join(", ")}`,
      `- description: ${skill.description}`,
      "Use this Product Skill as the task frame. Stay within its allowed tools unless the user explicitly changes direction.",
    ].join("\n"),
  };
}

export function buildProductSkillChoiceMessage(routeResult: ProductSkillRouteResult): string {
  const candidates = routeResult.candidates.map((skill) => `- ${skill.title}`).join("\n");
  return `我不确定你要使用哪个产品能力。请选择一个具体能力后再继续：\n${candidates}`;
}

function toMetadata(skill: ProductSkillDefinition): AgentSkillMetadata {
  const metadata = getProductSkillMetadata([skill])[0];
  if (!metadata) throw new Error(`Missing Product Skill metadata for ${skill.id}`);
  return metadata;
}

function scoreSkill(skillId: string, message: string): number {
  switch (skillId) {
    case "logo_design":
      return clampScore(
        scorePatterns(message, ["logo", "logotype", "wordmark", "标志", "字标", "品牌标识"]),
      );
    case "instagram_post":
      return clampScore(
        scorePatterns(message, ["instagram", "ins", "ig", "帖子", "post"]) +
          scorePatterns(message, ["社媒", "发布", "海报"]) * 0.5,
      );
    case "cross_platform_adaptation": {
      const platformMentions = countPatterns(message, [
        "小红书",
        "xhs",
        "rednote",
        "instagram",
        "tiktok",
        "抖音",
      ]);
      const platformScore = platformMentions >= 2 ? 0.5 : 0;
      return clampScore(
        scorePatterns(message, ["适配", "跨平台", "多平台", "resize", "format"]) + platformScore,
      );
    }
    default:
      return 0;
  }
}

function hasNoGenerationInstruction(message: string): boolean {
  return /先不(?:要|用)生成|不要生成|不用生成|先别生成|别生成|不生成|不要生图|不用生图|先不生图|先别生图/.test(
    message,
  );
}

function scorePatterns(message: string, patterns: string[]): number {
  return countPatterns(message, patterns) * 0.45;
}

function countPatterns(message: string, patterns: string[]): number {
  return patterns.filter((pattern) => message.includes(pattern)).length;
}

function clampScore(score: number): number {
  return Math.min(0.95, score);
}
