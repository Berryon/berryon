import type { AgentSkillMetadata } from "@repo/shared";
import type { AgentSystemBlock } from "../../lib/agent-model/types";
import {
  type ProductSkillDefinition,
  getProductSkillDefinition,
  getProductSkillMetadata,
  productSkillRegistry,
} from "./skill-registry";

type ProductSkillRouteKind = "explicit" | "needs_choice" | "none";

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

export function routeProductSkill({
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

  return { kind: "none", confidence: 0, candidates: [] };
}

export function filterToolsForSkill<T extends { name: string }>(
  tools: readonly T[],
  skill: ProductSkillDefinition | undefined,
): T[] {
  if (!skill) return [...tools];
  const allowed = new Set(skill.allowedTools);
  return tools.filter((tool) => tool.name === "read_canvas" || allowed.has(tool.name));
}

export function buildProductSkillSystemBlock(
  routeResult: ProductSkillRouteResult,
): AgentSystemBlock | null {
  if (routeResult.kind !== "explicit") return null;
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
