import { z } from "zod";

// --- Individual action schemas ---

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

// --- Discriminated union of all actions ---

export const agentActionSchema = z.discriminatedUnion("_type", [
  messageActionSchema,
  createCharacterCardActionSchema,
  updateCharacterCardActionSchema,
  moveShapeActionSchema,
  deleteShapeActionSchema,
  selectShapeActionSchema,
]);

// --- Top-level response schema ---

export const agentResponseSchema = z.object({
  actions: z.array(agentActionSchema),
});

// --- Derived types ---

export type MessageAction = z.infer<typeof messageActionSchema>;
export type CreateCharacterCardAction = z.infer<typeof createCharacterCardActionSchema>;
export type UpdateCharacterCardAction = z.infer<typeof updateCharacterCardActionSchema>;
export type MoveShapeAction = z.infer<typeof moveShapeActionSchema>;
export type DeleteShapeAction = z.infer<typeof deleteShapeActionSchema>;
export type SelectShapeAction = z.infer<typeof selectShapeActionSchema>;
export type AgentAction = z.infer<typeof agentActionSchema>;
export type AgentResponse = z.infer<typeof agentResponseSchema>;
