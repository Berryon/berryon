import { z } from "zod";
import { mediaReferenceSchema } from "./media-reference";

export const mockupBlendModeSchema = z.enum(["realistic", "multiply", "screen", "normal"]);

export const mockupSurfaceRequestSchema = z.strictObject({
  projectId: z.string().trim().min(1).max(128),
  imageUrl: mediaReferenceSchema,
});

export const mockupSurfaceResponseSchema = z.strictObject({
  depthMapDataUrl: z.string().nullable(),
  foregroundAlphaDataUrl: z.string().nullable(),
  width: z.number().int().positive(),
  height: z.number().int().positive(),
  mode: z.enum(["ai-depth", "client-fallback"]),
});

export const mockupDecalSchema = z.object({
  id: z.string().min(1).max(80),
  src: z.string().min(1).max(2048),
  name: z.string().max(160).optional(),
  /** Center X normalized 0..1 relative to the mockup surface width */
  x: z.number().finite(),
  /** Center Y normalized 0..1 relative to the mockup surface height */
  y: z.number().finite(),
  /** Width normalized relative to mockup surface width */
  w: z.number().finite().positive(),
  /** Height normalized relative to mockup surface height */
  h: z.number().finite().positive(),
  /** Rotation in radians */
  rotation: z.number().finite(),
  /** Opacity 0..1 */
  opacity: z.number().finite().min(0).max(1),
  /** Surface curvature warp strength 0..1 */
  warpStrength: z.number().finite().min(0).max(1),
  /** Surface shadow & highlight blending strength 0..1 */
  lightingStrength: z.number().finite().min(0).max(1),
  /** Whether to clip decal to the detected foreground subject */
  clipToSubject: z.boolean(),
  blendMode: mockupBlendModeSchema,
});

export type MockupBlendMode = z.infer<typeof mockupBlendModeSchema>;
export type MockupSurfaceRequest = z.infer<typeof mockupSurfaceRequestSchema>;
export type MockupSurfaceResponse = z.infer<typeof mockupSurfaceResponseSchema>;
export type MockupDecalLayer = z.infer<typeof mockupDecalSchema>;
