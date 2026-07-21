import { z } from "zod";
import {
  type AgentRunStatus,
  agentEventSchema,
  agentMessageSegmentSchema,
  agentRunStatusSchema,
} from "./agent";

const isoDateTimeSchema = z.string().datetime({ offset: true });
const trimmedRequiredStringSchema = z.string().trim().min(1);
const requiredUnknownSchema: z.ZodType<unknown> = z
  .unknown()
  .refine((value) => value !== undefined, "Required");

export const ADMIN_AGENT_CONVERSATION_LIST_PREVIEW_MAX_LENGTH = 500;

export const adminAgentConversationStatusSchema = agentRunStatusSchema;

export const adminAgentConversationListInputSchema = z
  .object({
    page: z.number().int().positive().default(1),
    limit: z.number().int().positive().max(100).default(20),
    search: trimmedRequiredStringSchema.optional(),
    status: z.string().trim().pipe(agentRunStatusSchema).optional(),
    model: trimmedRequiredStringSchema.optional(),
    from: z.string().trim().pipe(isoDateTimeSchema).optional(),
    to: z.string().trim().pipe(isoDateTimeSchema).optional(),
  })
  .superRefine((input, context) => {
    if (input.from && input.to && Date.parse(input.from) > Date.parse(input.to)) {
      context.addIssue({
        code: z.ZodIssueCode.custom,
        message: "from must be at or before to",
        path: ["from"],
      });
    }
  });

export const adminAgentConversationDetailInputSchema = z.object({
  runId: z.string().uuid(),
});

export const adminAgentConversationTokenUsageSchema = z.object({
  inputTokens: z.number().int().nonnegative(),
  outputTokens: z.number().int().nonnegative(),
  cacheCreationInputTokens: z.number().int().nonnegative(),
  cacheReadInputTokens: z.number().int().nonnegative(),
});

export const adminAgentConversationSummarySchema = z.object({
  id: z.string().uuid(),
  status: agentRunStatusSchema,
  model: z.string().nullable(),
  selectedSkillId: z.string().nullable(),
  createdAt: isoDateTimeSchema,
  updatedAt: isoDateTimeSchema,
  durationMs: z.number().int().nonnegative(),
  user: z.object({
    id: z.string().min(1),
    name: z.string(),
    email: z.string().email(),
  }),
  project: z.object({
    id: z.string().uuid(),
    name: z.string(),
    deletedAt: isoDateTimeSchema.nullable(),
  }),
  userMessagePreview: z.string().max(ADMIN_AGENT_CONVERSATION_LIST_PREVIEW_MAX_LENGTH).nullable(),
  turnCount: z.number().int().nonnegative(),
  toolNames: z
    .array(z.string().min(1))
    .refine((names) => new Set(names).size === names.length, "Tool names must be unique"),
  tokenUsage: adminAgentConversationTokenUsageSchema,
  hasError: z.boolean(),
  errorMessage: z.string().max(ADMIN_AGENT_CONVERSATION_LIST_PREVIEW_MAX_LENGTH).nullable(),
});

export const adminAgentConversationListResponseSchema = z.object({
  runs: z.array(adminAgentConversationSummarySchema),
  pagination: z.object({
    page: z.number().int().positive(),
    limit: z.number().int().positive().max(100),
    total: z.number().int().nonnegative(),
  }),
});

export const adminAgentConversationMessageSchema = z.object({
  id: z.string().uuid(),
  role: z.enum(["user", "assistant"]),
  content: z.array(agentMessageSegmentSchema),
  createdAt: isoDateTimeSchema,
});

export const adminAgentConversationEventSchema = agentEventSchema.and(
  z.object({
    id: z.string().uuid(),
    runId: z.string().uuid(),
    createdAt: isoDateTimeSchema,
  }),
);

export const adminAgentConversationStepSchema = z.object({
  id: z.string().uuid(),
  runId: z.string().uuid(),
  turnIndex: z.number().int().nonnegative(),
  provider: z.string().min(1),
  model: z.string().nullable(),
  requestHash: z.string().nullable(),
  responseContent: requiredUnknownSchema.nullable(),
  stopReason: z.string().nullable(),
  usage: requiredUnknownSchema.nullable(),
  createdAt: isoDateTimeSchema,
});

export const adminAgentConversationDetailSchema = z.object({
  run: adminAgentConversationSummarySchema,
  userMessage: adminAgentConversationMessageSchema.nullable(),
  assistantMessage: adminAgentConversationMessageSchema.nullable(),
  events: z.array(adminAgentConversationEventSchema),
  steps: z.array(adminAgentConversationStepSchema),
});

export type AdminAgentConversationStatus = AgentRunStatus;
export type AdminAgentConversationListInput = z.infer<typeof adminAgentConversationListInputSchema>;
export type AdminAgentConversationDetailInput = z.infer<
  typeof adminAgentConversationDetailInputSchema
>;
export type AdminAgentConversationTokenUsage = z.infer<
  typeof adminAgentConversationTokenUsageSchema
>;
export type AdminAgentConversationSummary = z.infer<typeof adminAgentConversationSummarySchema>;
export type AdminAgentConversationListResponse = z.infer<
  typeof adminAgentConversationListResponseSchema
>;
export type AdminAgentConversationMessage = z.infer<typeof adminAgentConversationMessageSchema>;
export type AdminAgentConversationEvent = z.infer<typeof adminAgentConversationEventSchema>;
export type AdminAgentConversationStep = z.infer<typeof adminAgentConversationStepSchema>;
export type AdminAgentConversationDetail = z.infer<typeof adminAgentConversationDetailSchema>;
