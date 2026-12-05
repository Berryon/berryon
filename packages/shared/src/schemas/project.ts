import { z } from "zod";
import { paginationSchema } from "./common";
import { nodeFlowDocumentSchema } from "./node-flow";

/**
 * Project schemas
 * For creating, updating, and validating canvas projects
 */

/**
 * Schema for creating a new project
 */
export const PROJECT_DESCRIPTION_MAX_LENGTH = 500;

export const chatComposerModeSchema = z.enum(["agent", "generate-image", "generate-video"]);
export type ChatComposerMode = z.infer<typeof chatComposerModeSchema>;

export const createProjectSchema = z.object({
  name: z.string().min(1, "Project name is required").max(100),
  description: z.string().max(PROJECT_DESCRIPTION_MAX_LENGTH).optional(),
  isPublic: z.boolean().default(false),
  defaultChatComposerMode: chatComposerModeSchema.optional(),
  canvasData: nodeFlowDocumentSchema
    .refine((document) => document.revision === 0 && document.runs.length === 0, {
      message: "New flows must start at revision zero without generation runs",
    })
    .optional(),
});

export type CreateProject = z.infer<typeof createProjectSchema>;

/**
 * Incremental delta patch for tldraw canvas autosaves.
 * Sends only changed/added/removed TLRecord entries instead of the entire multi-MB snapshot.
 */
export const canvasDeltaSchema = z.object({
  baseRevision: z.number().int().nonnegative(),
  schema: z.record(z.string(), z.unknown()).optional(),
  added: z.record(z.string(), z.unknown()).optional(),
  updated: z.record(z.string(), z.unknown()).optional(),
  removed: z.array(z.string().min(1)).max(2000).optional(),
  session: z.unknown().optional(),
});

export type CanvasDelta = z.infer<typeof canvasDeltaSchema>;

/**
 * Schema for updating a project
 */
export const updateProjectSchema = z
  .object({
    name: z.string().min(1).max(100).optional(),
    description: z.string().max(PROJECT_DESCRIPTION_MAX_LENGTH).optional(),
    canvasData: z.any().optional(), // tldraw TLRecord[] - any JSON data
    canvasDelta: canvasDeltaSchema.optional(),
    // Optional optimistic concurrency guard for full-snapshot canvasData saves.
    baseRevision: z.number().int().nonnegative().optional(),
    thumbnail: z.string().url().optional(),
    isPublic: z.boolean().optional(),
    folderId: z.guid().nullable().optional(),
  })
  .refine((data) => !(data.canvasData !== undefined && data.canvasDelta !== undefined), {
    message: "Cannot supply both canvasData and canvasDelta in the same update",
    path: ["canvasDelta"],
  });

export type UpdateProject = z.infer<typeof updateProjectSchema>;

export const updateProjectQuerySchema = z.object({
  response: z.enum(["full", "metadata"]).default("full"),
});

export const listProjectsSchema = paginationSchema.extend({
  search: z.string().trim().max(100).optional(),
  sort: z.enum(["updatedAt", "createdAt", "name"]).default("updatedAt"),
  order: z.enum(["asc", "desc"]).default("desc"),
  editorType: z.enum(["canvas", "flow"]).optional(),
  // Omitted: all projects; null: unfiled only; UUID: direct members of that folder.
  folderId: z.guid().nullable().optional(),
});

export type ListProjects = z.infer<typeof listProjectsSchema>;

export const projectListImageSchema = z.object({
  id: z.guid(),
  r2Url: z.string().url(),
  mediaType: z.string(),
  width: z.number().int().positive(),
  height: z.number().int().positive(),
  // Still image suitable for cards. Always present for images (same as r2Url); for videos it is
  // the persisted cover once one exists, otherwise null so clients use their video fallback.
  coverUrl: z.string().url().nullable().optional(),
});

export type ProjectListImage = z.infer<typeof projectListImageSchema>;

export const projectSummarySchema = z.object({
  id: z.guid(),
  userId: z.string(),
  name: z.string(),
  description: z.string().nullable(),
  defaultChatComposerMode: chatComposerModeSchema.nullable().optional(),
  thumbnail: z.string().url().nullable(),
  isPublic: z.boolean(),
  createdAt: z.string().datetime({ offset: true }),
  updatedAt: z.string().datetime({ offset: true }),
  images: z.array(projectListImageSchema),
  editorType: z.enum(["canvas", "flow"]).optional(),
  folderId: z.guid().nullable().optional(),
});

export type ProjectSummary = z.infer<typeof projectSummarySchema>;

export const listProjectsResponseSchema = z.object({
  projects: z.array(projectSummarySchema),
  pagination: z.object({
    page: z.number().int().positive(),
    limit: z.number().int().positive(),
    total: z.number().int().nonnegative(),
  }),
});

export type ListProjectsResponse = z.infer<typeof listProjectsResponseSchema>;

/**
 * Schema for project ID parameter
 */
export const projectIdSchema = z.object({
  id: z.guid(),
});

export type ProjectId = z.infer<typeof projectIdSchema>;

/**
 * Schema for project ID in body (for PATCH operations)
 */
export const projectIdBodySchema = z.object({
  projectId: z.guid(),
});

export type ProjectIdBody = z.infer<typeof projectIdBodySchema>;
