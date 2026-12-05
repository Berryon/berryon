import { z } from "zod";

/** Project folders are owner-scoped and may be nested; null parentId means root. */
export const PROJECT_FOLDER_NAME_MAX = 100;

const projectFolderNameSchema = z.string().trim().min(1).max(PROJECT_FOLDER_NAME_MAX);

export const createProjectFolderSchema = z.object({
  name: projectFolderNameSchema,
  parentId: z.guid().nullable().optional(),
});
export type CreateProjectFolder = z.infer<typeof createProjectFolderSchema>;

export const updateProjectFolderSchema = z.object({
  id: z.guid(),
  name: projectFolderNameSchema.optional(),
  parentId: z.guid().nullable().optional(),
  sortOrder: z.number().int().min(0).max(1_000_000).optional(),
});
export type UpdateProjectFolder = z.infer<typeof updateProjectFolderSchema>;

export const deleteProjectFolderSchema = z.object({
  id: z.guid(),
});
export type DeleteProjectFolder = z.infer<typeof deleteProjectFolderSchema>;

export const projectFolderSchema = z.object({
  id: z.guid(),
  name: z.string(),
  parentId: z.guid().nullable(),
  sortOrder: z.number().int().nonnegative(),
  createdAt: z.string().datetime({ offset: true }),
  updatedAt: z.string().datetime({ offset: true }),
});
export type ProjectFolder = z.infer<typeof projectFolderSchema>;
