import { formatSkillActivation } from "@mastra/core/workspace";
import {
  type AgentMessageSegment,
  type AgentSkillMetadata,
  skillSubmissionIssues,
} from "@repo/shared";
import type { AgentSystemBlock } from "../../lib/agent-model/types";
import { type CopyLanguageHint, chineseCopyFor } from "./response-language";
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
      // Deliverable skills treat conceptual inputs conversationally: the Agent inspects
      // user context and uses ask_user for anything missing rather than blocking with HTTP 400.
      const inputIssues =
        skill.category === "style" ? skillSubmissionIssues(skill.inputs, message, photos) : [];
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

  const missingGuidance = formatMissingInputGuidance(routeResult.skill, routeResult.inputIssues);
  return {
    text: [
      `## User-selected Skill\n${formatSkillActivation(toNativeSkill(routeResult.skill))}`,
      missingGuidance,
    ]
      .filter(Boolean)
      .join("\n\n"),
  };
}

function formatMissingInputGuidance(
  skill: ProductSkillDefinition,
  issues: ProductSkillRouteResult["inputIssues"],
): string {
  if (!issues?.length) return "";
  const roles = issues.map((issue) => {
    const role = skill.inputs.find((item) => item.key === issue.role);
    const label = role?.label.en ?? issue.role;
    return `${label} (${role?.kind ?? "input"}, ${issue.reason})`;
  });
  return [
    "### Missing or ambiguous required inputs",
    `This turn has not yet confirmed all required inputs for ${skill.title}: ${roles.join(", ")}.`,
    "Check the conversation and canvas references first. If any required input is still missing or unclear, call ask_user to ask the user for it before calling any image generation tool.",
  ].join("\n");
}

export function buildProductSkillChoiceMessage(
  routeResult: ProductSkillRouteResult,
  language?: CopyLanguageHint,
): string {
  const candidates = routeResult.candidates.map((skill) => `- ${skill.title}`).join("\n");
  return chineseCopyFor(language)
    ? `我不确定你要使用哪个产品能力。请选择一个具体能力后再继续：\n${candidates}`
    : `I'm not sure which capability you want to use. Pick one of these to continue:\n${candidates}`;
}

function toMetadata(skill: ProductSkillDefinition): AgentSkillMetadata {
  const metadata = getProductSkillMetadata([skill])[0];
  if (!metadata) throw new Error(`Missing Product Skill metadata for ${skill.id}`);
  return metadata;
}

// A successful conversation can end without an image. An attempted set with
// only failed generation actions cannot. Count recovered submissions first.
export function failedSkillSubmission(
  skill: ProductSkillDefinition | undefined,
  segments: AgentMessageSegment[],
) {
  return Boolean(
    skill &&
      skill.category !== "style" &&
      !segments.some((segment) => segment.type === "generation_task") &&
      segments.some(
        (segment) =>
          segment.type === "action" &&
          segment.action.type === "generate_image" &&
          segment.action.status === "error",
      ),
  );
}
