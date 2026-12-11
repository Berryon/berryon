import { z } from "zod";
import { aiModelSchema, aspectRatioSchema, imageSizeSchema } from "./ai-image";

export const AGENT_EFFECT_SKILL_IDS = [
  "photo-to-crayon",
  "photo-to-oil-painting",
  "cut-paper-collage-maker",
  "photo-to-illustration",
  "photo-to-anime",
  "ai-claymation-filter",
  "ai-vintage-poster-maker",
  "retro-geometric-poster-maker",
  "big-head-photo-maker",
  "photo-to-comic",
  "clumsy-scribble-generator",
  "ai-risograph-generator",
  "ai-cyanotype-generator",
  "ai-stipple-generator",
  "ai-woodcut-generator",
  "ai-etching-generator",
  "ai-linocut-generator",
  "ai-silkscreen-generator",
  "ai-future-art-generator",
  "game-camera",
  "ai-80s-style",
] as const;

const effectSkillIds: ReadonlySet<string> = new Set(AGENT_EFFECT_SKILL_IDS);

export function isAgentEffectSkillId(id: unknown): id is (typeof AGENT_EFFECT_SKILL_IDS)[number] {
  return typeof id === "string" && effectSkillIds.has(id);
}

// Persisted usage snapshots remain readable when the official catalog changes.
export const agentSkillMetadataSchema = z
  .object({
    id: z.string().regex(/^[a-z][a-z0-9_-]*$/),
    title: z.string().min(1).max(120),
    description: z.string().min(1).max(1024),
    version: z.string().min(1).max(128),
  })
  .strict();

export const agentSkillSnapshotV1Schema = agentSkillMetadataSchema
  .extend({
    instructions: z.string().min(1).max(20_000),
    references: z
      .record(z.string().max(200), z.string().max(20_000))
      .refine((files) => Object.keys(files).length <= 8),
    recipe: z
      .object({
        prompt: z.string().min(1).max(10_000),
        promptSlug: z.string().min(1),
        model: z.string().min(1),
        aspectRatio: z.string().min(1),
      })
      .strict(),
  })
  .strict();

export type AgentSkillMetadata = z.infer<typeof agentSkillMetadataSchema>;

export const AGENT_DELIVERABLE_SKILL_IDS = [
  "product-listing-pack",
  "social-carousel-pack",
  "brand-merch-mockups",
  "launch-campaign-pack",
] as const;
/**
 * Master switch for the four deliverable-pack skills (launch campaign, merch mockups,
 * product listing, social carousel). Disabled until paid pack calls go through the
 * `/skills/quote` flow. A code constant, not an env var, so deployment config cannot enable it.
 */
export const DELIVERABLE_PACK_SKILLS_ENABLED = false;
export type AgentEffectSkillId = (typeof AGENT_EFFECT_SKILL_IDS)[number];
export type OfficialSkillId = AgentEffectSkillId | (typeof AGENT_DELIVERABLE_SKILL_IDS)[number];
const officialIds: ReadonlySet<string> = new Set([
  ...AGENT_EFFECT_SKILL_IDS,
  ...AGENT_DELIVERABLE_SKILL_IDS,
]);
export function isOfficialSkillId(value: unknown): value is OfficialSkillId {
  return typeof value === "string" && officialIds.has(value);
}

const key = z.string().regex(/^[a-z][a-z0-9_-]{0,63}$/);
const binding = z.string().regex(/^[a-z][a-z0-9_-]*(?:\.(?:\*|index|[1-9]\d*))?$/);
const localized = z.strictObject({
  en: z.string().trim().min(1).max(4000),
  "zh-CN": z.string().trim().min(1).max(4000),
});
const inputBase = z.strictObject({
  key,
  label: localized,
  min: z.int().min(0).max(32),
  max: z.int().min(1).max(32),
});
export const skillImageMediaTypes = [
  "image/png",
  "image/gif",
  "image/jpeg",
  "image/webp",
  "image/avif",
] as const;
const inputSchema = z
  .discriminatedUnion("kind", [
    inputBase.extend({
      kind: z.literal("image"),
      mediaTypes: z.array(z.enum(skillImageMediaTypes)).min(1),
    }),
    inputBase.extend({
      kind: z.literal("text"),
      maxLength: z.int().positive().max(10000),
      distinct: z.boolean().optional(),
      defaultValue: localized.optional(),
    }),
    inputBase.extend({ kind: z.literal("color") }),
    inputBase.extend({ kind: z.literal("date") }),
  ])
  .refine((input) => input.min <= input.max, "Input minimum exceeds maximum")
  .refine(
    (input) =>
      input.kind !== "text" ||
      !input.defaultValue ||
      Object.values(input.defaultValue).every(
        (value) => value.length <= input.maxLength && !/^[.…]+$/.test(value),
      ),
    "Text defaults must fit the input and contain more than a placeholder",
  );

export type SkillInputRole = z.infer<typeof inputSchema>;
const publicSlot = z.strictObject({ key, name: localized, count: z.int().positive().max(32) });
const imageGeneration = z.strictObject({
  operation: z.literal("image_generate"),
  model: aiModelSchema,
  aspectRatio: aspectRatioSchema,
  imageSize: imageSizeSchema,
  quality: z.enum(["low", "medium", "high"]).optional(),
  framing: z.enum(["fixed", "source", "prefer-source"]),
});
const slot = publicSlot.extend({
  generation: z.discriminatedUnion("operation", [
    imageGeneration,
    z.strictObject({ operation: z.literal("image_background_remove") }),
  ]),
  finalPixels: z
    .strictObject({ width: z.int().positive().max(16384), height: z.int().positive().max(16384) })
    .optional(),
  // Frozen with the recipe. Older packs keep their original reference list and fingerprint.
  plateReferences: z.enum(["none", "predecessor-plate", "source"]).optional(),
  promptTemplate: z.string().max(10000),
  inputRoles: z.array(binding),
  dependsOn: z.array(binding),
  composition: z.strictObject({ template: key, revision: z.string().min(1) }).optional(),
});
const asset = z.strictObject({
  assetKey: z.string().min(1),
  alt: localized,
  crop: z.enum(["contain", "cover"]).optional(),
  focalPoint: z.tuple([z.number().min(0).max(1), z.number().min(0).max(1)]).optional(),
});
export const agentSkillCatalogEntrySchema = agentSkillMetadataSchema.extend({
  category: z.enum(["ecommerce", "social", "brand", "campaign", "style"]),
  inputs: z.array(inputSchema).max(32),
  slots: z.array(publicSlot).min(1).max(32),
  taskDraft: z.strictObject({
    revision: z.int().positive(),
    template: localized,
    placeholders: z.record(key, localized),
  }),
  cover: z.union([
    z.null(),
    asset,
    z.strictObject({ styleRoute: z.string().regex(/^\/[a-z0-9-]+$/), alt: localized }),
  ]),
  samples: z.array(asset.extend({ slot: key, kind: z.enum(["input", "output"]) })),
  recommended: z.boolean(),
  order: z.int(),
});
export type AgentSkillCatalogEntry = z.infer<typeof agentSkillCatalogEntrySchema>;
const definition = agentSkillCatalogEntrySchema.extend({
  snapshotVersion: z.literal(2),
  slots: z.array(slot).min(1).max(32),
  instructions: agentSkillSnapshotV1Schema.shape.instructions,
  references: agentSkillSnapshotV1Schema.shape.references,
});
export const styleSkillDefinitionSchema = definition.extend({
  category: z.literal("style"),
  slots: z.tuple([slot.extend({ count: z.literal(1), generation: imageGeneration })]),
  recipe: agentSkillSnapshotV1Schema.shape.recipe,
});
export const deliverableSkillDefinitionSchema = definition.extend({
  category: agentSkillCatalogEntrySchema.shape.category.exclude(["style"]),
  cover: asset,
});
export const agentSkillDefinitionSchema = z.discriminatedUnion("category", [
  styleSkillDefinitionSchema,
  deliverableSkillDefinitionSchema,
]);
export const agentSkillSnapshotSchema = z.union([
  agentSkillSnapshotV1Schema,
  agentSkillDefinitionSchema,
]);
export type AgentSkillDefinition = z.infer<typeof agentSkillDefinitionSchema>;
export type AgentSkillSnapshot = z.infer<typeof agentSkillSnapshotSchema>;
export type LegacySkillSnapshot = z.infer<typeof agentSkillSnapshotV1Schema>;
export type StyleSkillDefinition = z.infer<typeof styleSkillDefinitionSchema>;
export type DeliverableSkillDefinition = z.infer<typeof deliverableSkillDefinitionSchema>;
