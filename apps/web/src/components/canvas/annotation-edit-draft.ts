import { z } from "zod";
import type { AnnotationPromptNode } from "./annotation-edit-types";
import { ANNOTATION_EDIT_MODEL_IDS } from "./annotation-edit-utils";

const point = z.object({ x: z.number().min(0).max(1), y: z.number().min(0).max(1) });
const base = {
  id: z.string(),
  label: z.string(),
  color: z.string().regex(/^#[0-9a-f]{6}$/i),
  colorName: z.string(),
};
const annotation = z.discriminatedUnion("kind", [
  z.object({ ...base, kind: z.literal("point"), point }),
  z.object({
    ...base,
    kind: z.literal("area"),
    rect: point.extend({ w: z.number().min(0).max(1), h: z.number().min(0).max(1) }),
  }),
  z.object({ ...base, kind: z.literal("stroke"), paths: z.array(z.array(point).min(2)) }),
]);
const prompt: z.ZodType<AnnotationPromptNode> = z.lazy(() =>
  z.object({
    type: z.enum(["doc", "paragraph", "text", "hardBreak", "annotationReference"]),
    text: z.string().optional(),
    attrs: z.record(z.string(), z.unknown()).optional(),
    content: z.array(prompt).optional(),
  }),
);
const draft = z.object({
  annotations: z.array(annotation),
  promptDoc: prompt,
  modelId: z.enum(ANNOTATION_EDIT_MODEL_IDS),
});

export function readAnnotationDraft(value: unknown) {
  const parsed = draft.safeParse(value);
  return parsed.success ? parsed.data : null;
}
