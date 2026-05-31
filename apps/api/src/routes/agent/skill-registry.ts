import {
  type AgentSkillDefinition,
  type AgentSkillMetadata,
  type AgentSkillParamExtractorInput,
  type AgentSkillValidationResult,
  type AgentSkillValidatorInput,
  agentSkillDefinitionSchema,
  agentSkillMetadataSchema,
} from "@repo/shared";
import { z } from "zod";
import { agentToolRegistry } from "./tool-registry";

export type ProductSkillDefinition = AgentSkillDefinition;

const registeredToolNames = new Set(agentToolRegistry.map((tool) => tool.name));

const logoDesignInputSchema = z
  .object({
    brief: z.string().trim().min(1),
    style: z.string().trim().min(1).optional(),
    aspectRatio: z.string().default("1:1"),
    numberOfImages: z.number().int().min(1).max(4).default(4),
  })
  .strict();

const instagramPostInputSchema = z
  .object({
    brief: z.string().trim().min(1),
    platform: z.literal("instagram").default("instagram"),
    aspectRatio: z.enum(["1:1", "4:5", "9:16"]).default("4:5"),
    includeCaption: z.boolean().default(true),
  })
  .strict();

const crossPlatformAdaptationInputSchema = z
  .object({
    brief: z.string().trim().min(1),
    sourcePlatform: z.string().trim().min(1).optional(),
    targetPlatforms: z.array(z.string().trim().min(1)).min(1),
    preserveBrand: z.boolean().default(true),
  })
  .strict();

const skillOutputSchema = z
  .object({
    summary: z.string().optional(),
    taskIds: z.array(z.string()).optional(),
  })
  .passthrough();

function normalizeBrief(message: string): string {
  return message.trim() || "Create a polished brand asset.";
}

function inferTargetPlatforms(message: string): string[] {
  const normalizedMessage = message.toLowerCase();
  const platforms = [
    { id: "xiaohongshu", hints: ["小红书", "xhs", "rednote"] },
    { id: "instagram", hints: ["instagram", "ins", "ig"] },
    { id: "tiktok", hints: ["tiktok", "tik tok"] },
    { id: "douyin", hints: ["抖音", "douyin"] },
  ];
  const inferred = platforms
    .filter((platform) => platform.hints.some((hint) => normalizedMessage.includes(hint)))
    .map((platform) => platform.id);
  return inferred.length > 0 ? inferred : ["instagram", "xiaohongshu"];
}

function validateSkillInput(
  schema: z.ZodTypeAny,
  input: unknown,
  reason: string,
): AgentSkillValidationResult {
  const result = schema.safeParse(input);
  if (result.success) return { ok: true };

  return {
    ok: false,
    reason,
    issues: [...new Set(result.error.issues.map((issue) => String(issue.path[0] ?? "input")))],
  };
}

export function defineProductSkill(definition: unknown): ProductSkillDefinition {
  const skill = agentSkillDefinitionSchema.parse(definition);
  const unknownTools = skill.allowedTools.filter((toolName) => !registeredToolNames.has(toolName));
  if (unknownTools.length > 0) {
    throw new Error(`Unknown Product Skill tool: ${unknownTools.join(", ")}`);
  }
  return skill;
}

export const productSkillRegistry: ProductSkillDefinition[] = [
  defineProductSkill({
    id: "logo_design",
    title: "Logo Design",
    description: "Generate logo directions from a brand brief and optional visual references.",
    category: "brand",
    inputSchema: logoDesignInputSchema,
    outputSchema: skillOutputSchema,
    requiredContext: {
      selectedShapes: false,
      brandKit: true,
      assets: true,
      taskSummaries: false,
    },
    allowedTools: ["generate_image"],
    renderHint: {
      labelKey: "canvas.agent.skills.logoDesign",
      icon: "sparkle",
      resultCard: "media",
    },
    paramExtractor: ({ message }: AgentSkillParamExtractorInput) =>
      logoDesignInputSchema.parse({
        brief: normalizeBrief(message),
        aspectRatio: "1:1",
        numberOfImages: 4,
      }),
    validator: ({ input }: AgentSkillValidatorInput) =>
      validateSkillInput(
        logoDesignInputSchema,
        input,
        "Logo design requires a brief and 1-4 image candidates.",
      ),
    planBuilder: () => ({
      steps: [
        {
          id: "generate_logo_directions",
          title: "Generate logo directions",
          allowedTools: ["generate_image"],
        },
      ],
    }),
  }),
  defineProductSkill({
    id: "instagram_post",
    title: "Instagram Post",
    description: "Create an Instagram-ready visual and optional caption draft.",
    category: "social",
    inputSchema: instagramPostInputSchema,
    outputSchema: skillOutputSchema,
    requiredContext: {
      selectedShapes: false,
      brandKit: true,
      assets: true,
      taskSummaries: false,
    },
    allowedTools: ["generate_image", "create_script"],
    renderHint: {
      labelKey: "canvas.agent.skills.instagramPost",
      icon: "image",
      resultCard: "media",
    },
    paramExtractor: ({ message }: AgentSkillParamExtractorInput) =>
      instagramPostInputSchema.parse({
        brief: normalizeBrief(message),
        platform: "instagram",
        aspectRatio: "4:5",
        includeCaption: true,
      }),
    validator: ({ input }: AgentSkillValidatorInput) =>
      validateSkillInput(
        instagramPostInputSchema,
        input,
        "Instagram Post requires a brief and a supported Instagram aspect ratio.",
      ),
    planBuilder: () => ({
      steps: [
        {
          id: "generate_instagram_visual",
          title: "Generate Instagram visual",
          allowedTools: ["generate_image"],
        },
        {
          id: "draft_instagram_caption",
          title: "Draft Instagram caption",
          allowedTools: ["create_script"],
        },
      ],
    }),
  }),
  defineProductSkill({
    id: "cross_platform_adaptation",
    title: "Cross-platform Adaptation",
    description: "Adapt selected canvas content into platform-specific formats.",
    category: "layout",
    inputSchema: crossPlatformAdaptationInputSchema,
    outputSchema: skillOutputSchema,
    requiredContext: {
      selectedShapes: true,
      brandKit: true,
      assets: true,
      taskSummaries: true,
    },
    allowedTools: ["arrange_shapes", "generate_image", "create_script"],
    renderHint: {
      labelKey: "canvas.agent.skills.crossPlatformAdaptation",
      icon: "layout-grid",
      resultCard: "canvas",
    },
    paramExtractor: ({ message }: AgentSkillParamExtractorInput) =>
      crossPlatformAdaptationInputSchema.parse({
        brief: normalizeBrief(message),
        targetPlatforms: inferTargetPlatforms(message),
        preserveBrand: true,
      }),
    validator: ({ input }: AgentSkillValidatorInput) =>
      validateSkillInput(
        crossPlatformAdaptationInputSchema,
        input,
        "Cross-platform adaptation requires at least one target platform.",
      ),
    planBuilder: () => ({
      steps: [
        {
          id: "draft_platform_adaptation_notes",
          title: "Draft platform adaptation notes",
          allowedTools: ["create_script"],
        },
        {
          id: "arrange_selected_layout",
          title: "Arrange selected layout",
          allowedTools: ["arrange_shapes"],
        },
        {
          id: "generate_platform_visual",
          title: "Generate platform visual",
          allowedTools: ["generate_image"],
        },
      ],
    }),
  }),
];

export function getProductSkillMetadata(
  skills: ProductSkillDefinition[] = productSkillRegistry,
): AgentSkillMetadata[] {
  return skills.map((skill) =>
    agentSkillMetadataSchema.parse({
      id: skill.id,
      title: skill.title,
      description: skill.description,
      category: skill.category,
      requiredContext: skill.requiredContext,
      allowedTools: skill.allowedTools,
      renderHint: skill.renderHint,
    }),
  );
}

export function getProductSkillDefinition(
  id: string,
  skills: readonly ProductSkillDefinition[] = productSkillRegistry,
): ProductSkillDefinition | undefined {
  return skills.find((skill) => skill.id === id);
}
