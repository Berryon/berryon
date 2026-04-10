import { z } from "zod";

// --- Individual action schemas (LLM-outputtable) ---

export const messageActionSchema = z.object({
  _type: z.literal("message"),
  text: z.string(),
});

export const moveShapeActionSchema = z.object({
  _type: z.literal("move_shape"),
  shapeId: z.string(),
  x: z.number(),
  y: z.number(),
});

export const deleteShapeActionSchema = z.object({
  _type: z.literal("delete_shape"),
  shapeId: z.string(),
});

export const selectShapeActionSchema = z.object({
  _type: z.literal("select_shape"),
  shapeIds: z.array(z.string()),
});

export const generateImageActionSchema = z.object({
  _type: z.literal("generate_image"),
  prompt: z.string(),
  aspectRatio: z.enum(["1:1", "3:4", "4:3", "9:16", "16:9"]).optional(),
  numberOfImages: z.number().int().min(1).max(4).optional(),
  position: z.object({ x: z.number(), y: z.number() }).optional(),
});

export const createCharacterActionSchema = z.object({
  _type: z.literal("create_character"),
  name: z.string(),
  description: z.string().optional(),
  tags: z.array(z.string()).optional(),
  imagePrompt: z.string(),
  aspectRatio: z.enum(["1:1", "3:4", "4:3", "9:16", "16:9"]).optional(),
  position: z.object({ x: z.number(), y: z.number() }).optional(),
});

export const arrangeShapesActionSchema = z.object({
  _type: z.literal("arrange_shapes"),
  layout: z.enum(["grid", "row", "column", "free"]),
  positions: z.array(
    z.object({
      shapeId: z.string(),
      x: z.number(),
      y: z.number(),
    }),
  ),
  gap: z.number().optional(),
});

export const generateVideoActionSchema = z.object({
  _type: z.literal("generate_video"),
  prompt: z.string(),
  aspectRatio: z.enum(["16:9", "9:16"]).optional(),
  duration: z.number().int().min(4).max(8).optional(),
  position: z.object({ x: z.number(), y: z.number() }).optional(),
});

export const createScriptActionSchema = z.object({
  _type: z.literal("create_script"),
  title: z.string().optional(),
  content: z.string(),
  position: z.object({ x: z.number(), y: z.number() }).optional(),
});

export const updateScriptActionSchema = z.object({
  _type: z.literal("update_script"),
  shapeId: z.string(),
  title: z.string().optional(),
  content: z.string().optional(),
});

// --- Server-to-client SSE action schemas ---

export const generateImageStartActionSchema = z.object({
  _type: z.literal("generate_image_start"),
  placeholderId: z.string(),
  prompt: z.string(),
  aspectRatio: z.string().optional(),
  position: z.object({ x: z.number(), y: z.number() }).optional(),
  name: z.string().optional(),
});

export const generateImageResultActionSchema = z.object({
  _type: z.literal("generate_image_result"),
  placeholderId: z.string(),
  imageUrl: z.string(),
  imageId: z.string().optional(),
  width: z.number(),
  height: z.number(),
  name: z.string().optional(),
});

export const generateImageErrorActionSchema = z.object({
  _type: z.literal("generate_image_error"),
  placeholderId: z.string(),
  error: z.string(),
  name: z.string().optional(),
});

export const generateVideoStartActionSchema = z.object({
  _type: z.literal("generate_video_start"),
  placeholderId: z.string(),
  prompt: z.string(),
  aspectRatio: z.string().optional(),
  duration: z.number().optional(),
  position: z.object({ x: z.number(), y: z.number() }).optional(),
});

export const generateVideoResultActionSchema = z.object({
  _type: z.literal("generate_video_result"),
  placeholderId: z.string(),
  videoUrl: z.string(),
  videoId: z.string().optional(),
  width: z.number(),
  height: z.number(),
});

export const generateVideoErrorActionSchema = z.object({
  _type: z.literal("generate_video_error"),
  placeholderId: z.string(),
  error: z.string(),
});

export const generationTaskSubmittedActionSchema = z.object({
  _type: z.literal("generation_task_submitted"),
  taskId: z.string(),
  projectId: z.string(),
  mediaType: z.enum(["image", "video"]),
  prompt: z.string(),
  aspectRatio: z.string(),
  name: z.string().optional(),
});

// --- Full action union (includes server-to-client events, for frontend types) ---

export const agentActionSchema = z.discriminatedUnion("_type", [
  messageActionSchema,
  createCharacterActionSchema,
  moveShapeActionSchema,
  deleteShapeActionSchema,
  selectShapeActionSchema,
  generateImageActionSchema,
  arrangeShapesActionSchema,
  generateVideoActionSchema,
  generateImageStartActionSchema,
  generateImageResultActionSchema,
  generateImageErrorActionSchema,
  generateVideoStartActionSchema,
  generateVideoResultActionSchema,
  generateVideoErrorActionSchema,
  generationTaskSubmittedActionSchema,
  createScriptActionSchema,
  updateScriptActionSchema,
]);

// --- Action status schema (SSE action_status events) ---

export const actionStatusSchema = z.object({
  type: z.string(),
  label: z.string(),
  status: z.enum(["pending", "success", "error"]),
  error: z.string().optional(),
  attempt: z.number().optional(),
  taskId: z.string().optional(),
});

// --- Derived types ---

export type MessageAction = z.infer<typeof messageActionSchema>;
export type CreateCharacterAction = z.infer<typeof createCharacterActionSchema>;
export type MoveShapeAction = z.infer<typeof moveShapeActionSchema>;
export type DeleteShapeAction = z.infer<typeof deleteShapeActionSchema>;
export type SelectShapeAction = z.infer<typeof selectShapeActionSchema>;
export type GenerateImageAction = z.infer<typeof generateImageActionSchema>;
export type ArrangeShapesAction = z.infer<typeof arrangeShapesActionSchema>;
export type GenerateImageStartAction = z.infer<typeof generateImageStartActionSchema>;
export type GenerateImageResultAction = z.infer<typeof generateImageResultActionSchema>;
export type GenerateImageErrorAction = z.infer<typeof generateImageErrorActionSchema>;
export type GenerateVideoAction = z.infer<typeof generateVideoActionSchema>;
export type GenerateVideoStartAction = z.infer<typeof generateVideoStartActionSchema>;
export type GenerateVideoResultAction = z.infer<typeof generateVideoResultActionSchema>;
export type GenerateVideoErrorAction = z.infer<typeof generateVideoErrorActionSchema>;
export type CreateScriptAction = z.infer<typeof createScriptActionSchema>;
export type UpdateScriptAction = z.infer<typeof updateScriptActionSchema>;
export type GenerationTaskSubmittedAction = z.infer<typeof generationTaskSubmittedActionSchema>;
export type AgentAction = z.infer<typeof agentActionSchema>;
export type ActionStatus = z.infer<typeof actionStatusSchema>;
