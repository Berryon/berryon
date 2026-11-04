import { z } from "zod";

/** Media reference attached to a subject (AS08/AS09). URLs are CDN media only. */
export const subjectRefSchema = z.strictObject({
  mediaId: z.string().trim().min(1).max(256),
  url: z
    .string()
    .url()
    .max(2048)
    .refine((value) => {
      const host = new URL(value).hostname;
      return host === "berryon.art" || host.endsWith(".berryon.art");
    }, "Subject references must use Berryon media URLs"),
  mediaType: z.enum(["image", "video"]),
  width: z.number().int().positive().max(100_000).optional(),
  height: z.number().int().positive().max(100_000).optional(),
});
export type SubjectRef = z.infer<typeof subjectRefSchema>;

export const MAX_SUBJECT_REFS = 12;
export const subjectRefsSchema = z.array(subjectRefSchema).max(MAX_SUBJECT_REFS);
export const subjectNameSchema = z.string().trim().min(1).max(80);
export const subjectDescriptionSchema = z.string().trim().max(500);

export const listSubjectsSchema = z.strictObject({
  query: z.string().trim().max(80).optional(),
});
export const createSubjectSchema = z.strictObject({
  name: subjectNameSchema,
  description: subjectDescriptionSchema.optional(),
  refs: subjectRefsSchema.optional(),
});
export const updateSubjectSchema = z.strictObject({
  id: z.uuid(),
  name: subjectNameSchema.optional(),
  description: subjectDescriptionSchema.optional(),
  refs: subjectRefsSchema.optional(),
});
export const deleteSubjectSchema = z.strictObject({ id: z.uuid() });

export const subjectSchema = z.strictObject({
  id: z.uuid(),
  name: z.string(),
  description: z.string(),
  refs: z.array(subjectRefSchema),
  createdAt: z.string(),
  updatedAt: z.string(),
});
export type Subject = z.infer<typeof subjectSchema>;
export type ListSubjectsInput = z.infer<typeof listSubjectsSchema>;
export type CreateSubjectInput = z.infer<typeof createSubjectSchema>;
export type UpdateSubjectInput = z.infer<typeof updateSubjectSchema>;
export type DeleteSubjectInput = z.infer<typeof deleteSubjectSchema>;
