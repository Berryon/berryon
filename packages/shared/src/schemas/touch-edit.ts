import { z } from "zod";
import { mediaReferenceSchema } from "./media-reference";

const unitCoordinateSchema = z.number().finite().min(0).max(1);

export const touchEditAreaSchema = z.strictObject({
  x1: unitCoordinateSchema,
  y1: unitCoordinateSchema,
  x2: unitCoordinateSchema,
  y2: unitCoordinateSchema,
});

export const recognizePointSchema = z.strictObject({
  imageUrl: mediaReferenceSchema,
  x: unitCoordinateSchema,
  y: unitCoordinateSchema,
  area: touchEditAreaSchema.optional(),
  locale: z.string().trim().max(24).optional(),
});

export const recognizePointBboxSchema = z.strictObject({
  x: unitCoordinateSchema,
  y: unitCoordinateSchema,
  width: unitCoordinateSchema,
  height: unitCoordinateSchema,
});

export const recognizePointCandidateSchema = z.strictObject({
  label: z.string().trim().min(1).max(80),
  bbox: recognizePointBboxSchema.optional(),
});

export const recognizePointResponseSchema = z.strictObject({
  objectLabel: z.string().trim().min(1).max(80).nullable(),
  candidates: z.array(recognizePointCandidateSchema).max(6),
  source: z.enum(["vision", "fallback"]),
});

export type TouchEditArea = z.infer<typeof touchEditAreaSchema>;
export type RecognizePointRequest = z.infer<typeof recognizePointSchema>;
export type RecognizePointBbox = z.infer<typeof recognizePointBboxSchema>;
export type RecognizePointCandidate = z.infer<typeof recognizePointCandidateSchema>;
export type RecognizePointResponse = z.infer<typeof recognizePointResponseSchema>;
