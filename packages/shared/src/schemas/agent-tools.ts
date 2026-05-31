import { z } from "zod";

const zodSchemaLikeSchema = z.custom<z.ZodTypeAny>(
  (value) => value instanceof z.ZodType,
  "Expected a Zod schema",
);

export const agentToolExecutionSchema = z.enum(["server", "client", "hybrid"]);

export const agentToolRenderHintSchema = z
  .object({
    labelKey: z.string().min(1),
    icon: z.string().min(1).optional(),
    resultCard: z.enum(["status", "media", "canvas", "confirmation", "none"]),
  })
  .strict();

export const agentToolJsonSchemaObjectSchema = z
  .object({
    type: z.literal("object"),
    properties: z.record(z.unknown()).optional(),
    required: z.array(z.string()).optional(),
    additionalProperties: z.boolean().optional(),
  })
  .passthrough();

export const agentToolAnthropicSchema = z
  .object({
    name: z.string().min(1),
    description: z.string().min(1),
    strict: z.boolean().optional(),
    input_schema: agentToolJsonSchemaObjectSchema,
  })
  .strict();

export const agentToolMetadataSchema = z
  .object({
    name: z.string().min(1),
    execution: agentToolExecutionSchema,
    mutatesCanvas: z.boolean(),
    costsCredits: z.boolean(),
    requiresConfirmation: z.boolean(),
    parallelSafe: z.boolean(),
    renderHint: agentToolRenderHintSchema,
  })
  .strict();

export const agentToolDefinitionSchema = agentToolMetadataSchema
  .extend({
    inputSchema: zodSchemaLikeSchema,
    resultSchema: zodSchemaLikeSchema,
    anthropicTool: agentToolAnthropicSchema,
  })
  .strict();

export type AgentToolExecution = z.infer<typeof agentToolExecutionSchema>;
export type AgentToolRenderHint = z.infer<typeof agentToolRenderHintSchema>;
export type AgentToolMetadata = z.infer<typeof agentToolMetadataSchema>;
export type AgentToolDefinition = z.infer<typeof agentToolDefinitionSchema>;
