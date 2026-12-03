import { formatSkillActivation } from "@mastra/core/workspace";
import { type AgentSkillMetadata, skillSubmissionIssues } from "@repo/shared";
import type { AgentSystemBlock } from "../../lib/agent-model/types";
import {
  getProductSkillDefinition,
  getProductSkillMetadata,
  type ProductSkillDefinition,
  productSkillRegistry,
  toNativeSkill,
} from "./skill-registry";

type ProductSkillRouteKind = "explicit" | "needs_choice" | "none";

export type ProductSkillRouteResult = {
  kind: ProductSkillRouteKind;
  confidence: number;
  skill?: ProductSkillDefinition;
  candidates: AgentSkillMetadata[];
  inputIssues?: ReturnType<typeof skillSubmissionIssues>;
  reason?: string;
};

type RouteProductSkillInput = {
  message: string;
  photos?: string[];
  selectedSkillId?: string;
  skills?: readonly ProductSkillDefinition[];
};

export function routeProductSkill({
  selectedSkillId,
  message,
  photos = [],
  skills = productSkillRegistry,
}: RouteProductSkillInput): ProductSkillRouteResult {
  if (selectedSkillId) {
    const skill = getProductSkillDefinition(selectedSkillId, skills);
    if (skill) {
      const inputIssues = skillSubmissionIssues(skill.inputs, message, photos);
      return {
        inputIssues,
        kind: "explicit",
        confidence: 1,
        skill,
        candidates: [toMetadata(skill)],
      };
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

export function buildProductSkillSystemBlock(
  routeResult: ProductSkillRouteResult,
): AgentSystemBlock | null {
  if (routeResult.kind !== "explicit") return null;
  if (!routeResult.skill) return null;

  return {
    text: `## User-selected Skill\n${formatSkillActivation(toNativeSkill(routeResult.skill))}`,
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
