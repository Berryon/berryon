import { z } from "zod";

/**
 * PDP Pack: one product photo plus a structured brief becomes a complete set of commerce
 * imagery. The unit of delivery is a pack, not an image, so every contract here is
 * pack-scoped: one style lock, one ordered slot list, one copy table, one manifest.
 *
 * Two rules make the set coherent and are enforced by the schemas:
 * 1. The style lock is structured data. It serializes into every child prompt and is also
 *    reused as the board's design tokens, so images and overlaid text share one visual system.
 * 2. Marketing copy never comes from the image model. Every copy field carries the evidence
 *    that supports it; a field without evidence fails validation instead of being invented.
 */

const hexColorSchema = z.string().regex(/^#[0-9A-Fa-f]{6}$/, "Must be a 6-digit hex color");

/** Slot roles cover the two deliverables: gallery heroes and PDP detail blocks. */
export const pdpSlotRoleSchema = z.enum([
  "hero-packshot",
  "hero-angle",
  "hero-texture",
  "hero-lifestyle",
  "hero-scale",
  "detail-benefit",
  "detail-mechanism",
  "detail-material",
  "detail-steps",
  "detail-scene",
  "detail-compare",
  "detail-trust",
]);

export type PdpSlotRole = z.infer<typeof pdpSlotRoleSchema>;

/** Marketplace galleries are square; PDP detail blocks are portrait. */
export const pdpAspectRatioSchema = z.enum(["1:1", "2:3"]);

export type PdpAspectRatio = z.infer<typeof pdpAspectRatioSchema>;

const heroRoles = new Set<PdpSlotRole>([
  "hero-packshot",
  "hero-angle",
  "hero-texture",
  "hero-lifestyle",
  "hero-scale",
]);

export function expectedAspectForRole(role: PdpSlotRole): PdpAspectRatio {
  return heroRoles.has(role) ? "1:1" : "2:3";
}

export const pdpStyleLockSchema = z.object({
  name: z.string().min(1),
  /** Named, ordered palette. `background` and `ink` drive both prompts and text layers. */
  palette: z.object({
    background: hexColorSchema,
    surface: hexColorSchema,
    ink: hexColorSchema,
    accent: hexColorSchema,
    secondary: hexColorSchema,
  }),
  temperature: z.enum(["warm", "neutral", "cool"]),
  /** Font families are referenced by id so the board can resolve them to real webfonts. */
  typePair: z.object({
    headlineFont: z.string().min(1),
    bodyFont: z.string().min(1),
    headlineWeight: z.number().int().min(300).max(900),
    tracking: z.enum(["tight", "normal", "wide"]),
  }),
  background: z.object({
    kind: z.enum(["seamless", "paper", "wood", "stone", "studio-gradient"]),
    note: z.string().min(1),
  }),
  light: z.object({
    direction: z.enum(["left", "right", "top", "front"]),
    quality: z.enum(["soft", "hard", "diffused"]),
    note: z.string().min(1),
  }),
  radius: z.object({
    cardPx: z.number().int().min(0),
    imagePx: z.number().int().min(0),
  }),
  iconStroke: z.number().min(0),
});

export type PdpStyleLock = z.infer<typeof pdpStyleLockSchema>;

export const PDP_TEXT_ZONES = ["none", "top", "bottom", "left", "right"] as const;
export const pdpTextZoneSchema = z.enum(PDP_TEXT_ZONES);

export type PdpTextZone = z.infer<typeof pdpTextZoneSchema>;

/**
 * Serialize the lock into the prompt block that is copied verbatim into every slot prompt.
 * Deterministic ordering keeps prompts and cached providers stable.
 */
export function serializePdpStyleLock(lock: PdpStyleLock): string {
  const lines = [
    `CAMPAIGN STYLE LOCK — ${lock.name}`,
    `Palette: background ${lock.palette.background}, surface ${lock.palette.surface}, ink ${lock.palette.ink}, accent ${lock.palette.accent}, secondary ${lock.palette.secondary}.`,
    `Color temperature: ${lock.temperature}.`,
    `Background: ${lock.background.kind} — ${lock.background.note}.`,
    `Light: ${lock.light.quality}, ${lock.light.direction} — ${lock.light.note}.`,
    `Typography on overlays: ${lock.typePair.headlineFont} headline at ${lock.typePair.headlineWeight}, ${lock.typePair.bodyFont} body, ${lock.typePair.tracking} tracking.`,
    `Corners: ${lock.radius.cardPx}px cards, ${lock.radius.imagePx}px images. Icon stroke ${lock.iconStroke}px.`,
    "Apply this block exactly to every image in the set so the set reads as one campaign.",
  ];
  return lines.join("\n");
}

/** A single piece of overlay copy plus the evidence that lets it ship. */
export const pdpCopyFieldSchema = z.object({
  key: z.string().min(1),
  label: z.string().min(1),
  value: z.string().min(1),
  /**
   * Where the claim comes from: a spec sheet row, a lab report, a packaging photo, or the
   * merchant's own brief. Deliberately required — unsupported claims are the main way
   * e-commerce imagery misleads buyers.
   */
  evidence: z.string().min(1),
});

export type PdpCopyField = z.infer<typeof pdpCopyFieldSchema>;

export const pdpPackSlotSchema = z.object({
  id: z.string().min(1),
  role: pdpSlotRoleSchema,
  aspect: pdpAspectRatioSchema,
  /** The slot-specific directive appended after the style lock. */
  promptFragment: z.string().min(1),
  negative: z.string().optional(),
  /** Whether the product photo is attached as a reference image. */
  reference: z.enum(["source", "none"]),
  /** How many candidates to render; outliers beyond the first are regenerated. */
  candidates: z.number().int().min(1).max(4),
  /** Where the overlay copy will sit, so the prompt can keep that area quiet. */
  textZone: pdpTextZoneSchema,
  copyFields: z.array(pdpCopyFieldSchema),
});

export type PdpPackSlot = z.infer<typeof pdpPackSlotSchema>;

export const pdpPackProductSchema = z.object({
  name: z.string().min(1),
  category: z.string().min(1),
  audience: z.string().min(1),
  /** Differentiators are buyer-facing and must be evidence-backed by `slot.copyFields`. */
  differentiators: z.array(z.string().min(1)).min(1),
  priceBand: z.string().min(1),
  /** Marketplace rules differ; the pack records which channels it was built for. */
  channels: z.array(z.enum(["amazon", "shopify", "tiktok-shop", "own-store"])).min(1),
});

export type PdpPackProduct = z.infer<typeof pdpPackProductSchema>;

export const pdpPackDefinitionSchema = z
  .object({
    version: z.literal(1),
    id: z.string().regex(/^[a-z0-9-]+$/, "Use kebab-case ids"),
    product: pdpPackProductSchema,
    styleLock: pdpStyleLockSchema,
    slots: z.array(pdpPackSlotSchema).min(2),
  })
  .superRefine((pack, ctx) => {
    const ids = new Set<string>();
    for (const slot of pack.slots) {
      if (ids.has(slot.id)) {
        ctx.addIssue({ code: "custom", message: `Duplicate slot id: ${slot.id}`, path: ["slots"] });
      }
      ids.add(slot.id);
      const expected = expectedAspectForRole(slot.role);
      if (slot.aspect !== expected) {
        ctx.addIssue({
          code: "custom",
          message: `Slot ${slot.id} is ${slot.role} and must be ${expected}, got ${slot.aspect}`,
          path: ["slots"],
        });
      }
      if (slot.textZone !== "none" && slot.copyFields.length === 0) {
        ctx.addIssue({
          code: "custom",
          message: `Slot ${slot.id} reserves a text zone but has no copy fields`,
          path: ["slots"],
        });
      }
    }
    const heroCount = pack.slots.filter(
      (slot) => expectedAspectForRole(slot.role) === "1:1",
    ).length;
    if (heroCount < 3) {
      ctx.addIssue({
        code: "custom",
        message: "A pack needs at least three hero slots",
        path: ["slots"],
      });
    }
  });

export type PdpPackDefinition = z.infer<typeof pdpPackDefinitionSchema>;

export const pdpPackAssetSchema = z.object({
  slotId: z.string().min(1),
  candidate: z.number().int().min(1),
  path: z.string().min(1),
  width: z.number().int().positive(),
  height: z.number().int().positive(),
  bytes: z.number().int().positive(),
});

export type PdpPackAsset = z.infer<typeof pdpPackAssetSchema>;

export const pdpConsistencyCheckSchema = z.object({
  slotId: z.string().min(1),
  candidate: z.number().int().min(1),
  /** 0-100 product fidelity against the uploaded photo. */
  fidelityScore: z.number().min(0).max(100),
  verdict: z.enum(["pass", "review", "fail"]),
  notes: z.string(),
});

export type PdpConsistencyCheck = z.infer<typeof pdpConsistencyCheckSchema>;

export const pdpPackManifestSchema = z.object({
  version: z.literal(1),
  packId: z.string().min(1),
  product: pdpPackProductSchema,
  styleLock: pdpStyleLockSchema,
  generatedAt: z.string().datetime(),
  /** Reference photo the set was generated from. */
  source: z.object({
    path: z.string().min(1),
    width: z.number().int().positive(),
    height: z.number().int().positive(),
  }),
  assets: z.array(pdpPackAssetSchema),
  checks: z.array(pdpConsistencyCheckSchema),
  slots: z.array(pdpPackSlotSchema),
});

export type PdpPackManifest = z.infer<typeof pdpPackManifestSchema>;
