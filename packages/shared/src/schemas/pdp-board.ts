import { z } from "zod";
import { pdpStyleLockSchema } from "./pdp-pack";

/**
 * Board document for a PDP pack.
 *
 * This is the renderer-agnostic layout that both the HTML preview and the canvas consume:
 * positioned image, text and rect nodes with no knowledge of CSS or tldraw. The canvas adapter
 * maps these nodes to image/text shapes one-to-one, so what a merchant sees in the preview is
 * what lands on the canvas.
 */

export const pdpBoardTextKindSchema = z.enum([
  "headline",
  "subhead",
  "body",
  "bullet",
  "spec",
  "step",
  "row",
  "caption",
]);

export type PdpBoardTextKind = z.infer<typeof pdpBoardTextKindSchema>;

export const pdpBoardTextSchema = z.object({
  kind: pdpBoardTextKindSchema,
  text: z.string(),
  emphasis: z.boolean().optional(),
});

export type PdpBoardText = z.infer<typeof pdpBoardTextSchema>;

export const pdpBoardTextZoneSchema = z.enum(["top", "bottom", "left", "right"]);

export const pdpBoardImageNodeSchema = z.object({
  type: z.literal("image"),
  id: z.string(),
  x: z.number(),
  y: z.number(),
  w: z.number().positive(),
  h: z.number().positive(),
  /** Pack-relative image path; the consumer resolves it to a durable URL. */
  src: z.string(),
  radius: z.number().min(0),
  overlay: z
    .object({
      zone: pdpBoardTextZoneSchema,
      padding: z.number().min(0),
      items: z.array(pdpBoardTextSchema),
    })
    .optional(),
});

export type PdpBoardImageNode = z.infer<typeof pdpBoardImageNodeSchema>;

export const pdpBoardTextFontSchema = z.enum(["headline", "body", "mono"]);

export const pdpBoardTextNodeSchema = z.object({
  type: z.literal("text"),
  id: z.string(),
  x: z.number(),
  y: z.number(),
  w: z.number().positive(),
  text: z.string(),
  font: pdpBoardTextFontSchema,
  size: z.number().positive(),
  weight: z.number().int().min(100).max(900),
  color: z.string().regex(/^#[0-9A-Fa-f]{6}$/),
  opacity: z.number().min(0).max(1).optional(),
  lineHeight: z.number().positive(),
  letterSpacing: z.number().optional(),
  uppercase: z.boolean().optional(),
  align: z.enum(["left", "center"]).optional(),
});

export type PdpBoardTextNode = z.infer<typeof pdpBoardTextNodeSchema>;

/** Decorative fills (palette chips). Renderers may skip these without losing content. */
export const pdpBoardRectNodeSchema = z.object({
  type: z.literal("rect"),
  id: z.string(),
  x: z.number(),
  y: z.number(),
  w: z.number().positive(),
  h: z.number().positive(),
  fill: z.string().regex(/^#[0-9A-Fa-f]{6}$/),
  radius: z.number().min(0),
  opacity: z.number().min(0).max(1).optional(),
});

export type PdpBoardRectNode = z.infer<typeof pdpBoardRectNodeSchema>;

export const pdpBoardNodeSchema = z.discriminatedUnion("type", [
  pdpBoardImageNodeSchema,
  pdpBoardTextNodeSchema,
  pdpBoardRectNodeSchema,
]);

export type PdpBoardNode = z.infer<typeof pdpBoardNodeSchema>;

export const pdpBoardDocumentSchema = z.object({
  version: z.literal(1),
  packId: z.string().min(1),
  width: z.number().positive(),
  height: z.number().positive(),
  styleLock: pdpStyleLockSchema,
  nodes: z.array(pdpBoardNodeSchema),
});

export type PdpBoardDocument = z.infer<typeof pdpBoardDocumentSchema>;
