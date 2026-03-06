import { z } from "zod";

// --- Individual action schemas (LLM-outputtable) ---

export const messageActionSchema = z.object({
  _type: z.literal("message"),
  text: z.string(),
});

export const createCharacterCardActionSchema = z.object({
  _type: z.literal("create_character_card"),
  name: z.string(),
  description: z.string().optional(),
  tags: z.array(z.string()).optional(),
  position: z.object({ x: z.number(), y: z.number() }).optional(),
});

export const updateCharacterCardActionSchema = z.object({
  _type: z.literal("update_character_card"),
  shapeId: z.string(),
  name: z.string().optional(),
  description: z.string().optional(),
  tags: z.array(z.string()).optional(),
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

export const createCharacterCardWithImageActionSchema = z.object({
  _type: z.literal("create_character_card_with_image"),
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

export const parseScriptActionSchema = z.object({
  _type: z.literal("parse_script"),
  scriptShapeId: z.string().optional(),
  scriptContent: z.string(),
  scriptTitle: z.string().optional(),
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

// --- LLM action union (what the LLM can output, used by Output.object()) ---

export const agentLLMActionSchema = z.discriminatedUnion("_type", [
  messageActionSchema,
  createCharacterCardWithImageActionSchema,
  updateCharacterCardActionSchema,
  moveShapeActionSchema,
  deleteShapeActionSchema,
  selectShapeActionSchema,
  generateImageActionSchema,
  arrangeShapesActionSchema,
  generateVideoActionSchema,
  parseScriptActionSchema,
  createScriptActionSchema,
  updateScriptActionSchema,
]);

// --- Server-to-client SSE action schemas ---

export const generateImageStartActionSchema = z.object({
  _type: z.literal("generate_image_start"),
  placeholderId: z.string(),
  prompt: z.string(),
  aspectRatio: z.string().optional(),
  position: z.object({ x: z.number(), y: z.number() }).optional(),
  characterCardName: z.string().optional(),
});

export const generateImageResultActionSchema = z.object({
  _type: z.literal("generate_image_result"),
  placeholderId: z.string(),
  imageUrl: z.string(),
  imageId: z.string().optional(),
  width: z.number(),
  height: z.number(),
  characterCardName: z.string().optional(),
});

export const generateImageErrorActionSchema = z.object({
  _type: z.literal("generate_image_error"),
  placeholderId: z.string(),
  error: z.string(),
  characterCardName: z.string().optional(),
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

export const parseScriptStartActionSchema = z.object({
  _type: z.literal("parse_script_start"),
  scriptShapeId: z.string().optional(),
});

export const parseScriptResultActionSchema = z.object({
  _type: z.literal("parse_script_result"),
  scriptShapeId: z.string().optional(),
  scriptTitle: z.string().optional(),
  position: z.object({ x: z.number(), y: z.number() }).optional(),
  cards: z.array(
    z.object({
      order: z.number(),
      title: z.string().optional(),
      description: z.string(),
      dialogue: z.string(),
      shotType: z.string(),
      gridCols: z.number().optional(),
      gridRows: z.number().optional(),
      gridLabels: z
        .array(z.object({ row: z.number(), col: z.number(), text: z.string() }))
        .optional(),
    }),
  ),
});

export const parseScriptErrorActionSchema = z.object({
  _type: z.literal("parse_script_error"),
  scriptShapeId: z.string().optional(),
  error: z.string(),
});

// --- Full action union (includes server-to-client events, for frontend types) ---

export const agentActionSchema = z.discriminatedUnion("_type", [
  messageActionSchema,
  createCharacterCardActionSchema,
  updateCharacterCardActionSchema,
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
  parseScriptActionSchema,
  createScriptActionSchema,
  updateScriptActionSchema,
  parseScriptStartActionSchema,
  parseScriptResultActionSchema,
  parseScriptErrorActionSchema,
]);

// --- Top-level response schema (LLM output) ---

export const agentResponseSchema = z.object({
  actions: z.array(agentLLMActionSchema),
  done: z.boolean().optional(),
});

// --- Derived types ---

export type MessageAction = z.infer<typeof messageActionSchema>;
export type CreateCharacterCardAction = z.infer<typeof createCharacterCardActionSchema>;
export type UpdateCharacterCardAction = z.infer<typeof updateCharacterCardActionSchema>;
export type MoveShapeAction = z.infer<typeof moveShapeActionSchema>;
export type DeleteShapeAction = z.infer<typeof deleteShapeActionSchema>;
export type SelectShapeAction = z.infer<typeof selectShapeActionSchema>;
export type GenerateImageAction = z.infer<typeof generateImageActionSchema>;
export type ArrangeShapesAction = z.infer<typeof arrangeShapesActionSchema>;
export type CreateCharacterCardWithImageAction = z.infer<
  typeof createCharacterCardWithImageActionSchema
>;
export type GenerateImageStartAction = z.infer<typeof generateImageStartActionSchema>;
export type GenerateImageResultAction = z.infer<typeof generateImageResultActionSchema>;
export type GenerateImageErrorAction = z.infer<typeof generateImageErrorActionSchema>;
export type GenerateVideoAction = z.infer<typeof generateVideoActionSchema>;
export type GenerateVideoStartAction = z.infer<typeof generateVideoStartActionSchema>;
export type GenerateVideoResultAction = z.infer<typeof generateVideoResultActionSchema>;
export type GenerateVideoErrorAction = z.infer<typeof generateVideoErrorActionSchema>;
export type ParseScriptAction = z.infer<typeof parseScriptActionSchema>;
export type ParseScriptStartAction = z.infer<typeof parseScriptStartActionSchema>;
export type ParseScriptResultAction = z.infer<typeof parseScriptResultActionSchema>;
export type ParseScriptErrorAction = z.infer<typeof parseScriptErrorActionSchema>;
export type CreateScriptAction = z.infer<typeof createScriptActionSchema>;
export type UpdateScriptAction = z.infer<typeof updateScriptActionSchema>;
export type AgentLLMAction = z.infer<typeof agentLLMActionSchema>;
export type AgentAction = z.infer<typeof agentActionSchema>;
export type AgentResponse = z.infer<typeof agentResponseSchema>;
