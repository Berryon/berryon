import { z } from "zod";
import {
  type AgentRunStatus,
  agentEventSchema,
  agentMessageGenerationTaskSegmentSchema,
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
export const adminAgentConversationToolFilterSchema = z.enum([
  "all",
  "no_tools",
  "generate_image",
  "generate_video",
  "create_character",
]);

export const adminAgentConversationListInputSchema = z
  .object({
    page: z.number().int().positive().default(1),
    limit: z.number().int().positive().max(100).default(20),
    search: trimmedRequiredStringSchema.optional(),
    status: z.string().trim().pipe(agentRunStatusSchema).optional(),
    model: trimmedRequiredStringSchema.optional(),
    toolFilter: adminAgentConversationToolFilterSchema.optional(),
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

export const adminAgentConversationProjectListInputSchema = z.object({
  page: z.number().int().positive().default(1),
  limit: z.number().int().positive().max(100).default(20),
  search: trimmedRequiredStringSchema.optional(),
});

export const adminAgentConversationProjectDetailInputSchema = z.object({
  projectId: z.string().uuid(),
  toolFilter: adminAgentConversationToolFilterSchema.optional(),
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
  requestId: z.string().nullable().optional(),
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
  anomalyCount: z.number().int().nonnegative(),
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
    sequence: z.number().int().positive(),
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
  requestSnapshot: requiredUnknownSchema.nullable(),
  generationTasks: z.array(agentMessageGenerationTaskSegmentSchema),
  events: z.array(adminAgentConversationEventSchema),
  steps: z.array(adminAgentConversationStepSchema),
});

export const adminAgentConversationProjectSummarySchema = z.object({
  projectId: z.string().uuid(),
  name: z.string(),
  deletedAt: isoDateTimeSchema.nullable(),
  user: z.object({
    id: z.string().min(1),
    name: z.string(),
    email: z.string().email(),
  }),
  conversationTurnCount: z.number().int().nonnegative(),
  latestUserMessagePreview: z
    .string()
    .max(ADMIN_AGENT_CONVERSATION_LIST_PREVIEW_MAX_LENGTH)
    .nullable(),
  attentionCount: z.number().int().nonnegative(),
  lastActivityAt: isoDateTimeSchema.nullable(),
  latestTurnStatus: agentRunStatusSchema.nullable(),
});

export const adminAgentConversationProjectListResponseSchema = z.object({
  projects: z.array(adminAgentConversationProjectSummarySchema),
  pagination: z.object({
    page: z.number().int().positive(),
    limit: z.number().int().positive().max(100),
    total: z.number().int().nonnegative(),
  }),
});

export const adminAgentConversationProjectDetailSchema = z.object({
  project: z.object({
    id: z.string().uuid(),
    name: z.string(),
    deletedAt: isoDateTimeSchema.nullable(),
  }),
  user: z.object({
    id: z.string().min(1),
    name: z.string(),
    email: z.string().email(),
  }),
  runs: z.array(adminAgentConversationSummarySchema),
  messages: z.array(
    adminAgentConversationMessageSchema.extend({
      runId: z.string().uuid().nullable(),
    }),
  ),
});

export type AdminAgentConversationStatus = AgentRunStatus;
export type AdminAgentConversationToolFilter = z.infer<
  typeof adminAgentConversationToolFilterSchema
>;
export type AdminAgentConversationListInput = z.infer<typeof adminAgentConversationListInputSchema>;
export type AdminAgentConversationDetailInput = z.infer<
  typeof adminAgentConversationDetailInputSchema
>;
export type AdminAgentConversationProjectListInput = z.infer<
  typeof adminAgentConversationProjectListInputSchema
>;
export type AdminAgentConversationProjectDetailInput = z.infer<
  typeof adminAgentConversationProjectDetailInputSchema
>;
export type AdminAgentConversationTokenUsage = z.infer<
  typeof adminAgentConversationTokenUsageSchema
>;
export type AdminAgentConversationSummary = z.infer<typeof adminAgentConversationSummarySchema>;
export type AdminAgentConversationListResponse = z.infer<
  typeof adminAgentConversationListResponseSchema
>;
export type AdminAgentConversationProjectSummary = z.infer<
  typeof adminAgentConversationProjectSummarySchema
>;
export type AdminAgentConversationProjectListResponse = z.infer<
  typeof adminAgentConversationProjectListResponseSchema
>;
export type AdminAgentConversationProjectDetail = z.infer<
  typeof adminAgentConversationProjectDetailSchema
>;
export type AdminAgentConversationMessage = z.infer<typeof adminAgentConversationMessageSchema>;
export type AdminAgentConversationEvent = z.infer<typeof adminAgentConversationEventSchema>;
export type AdminAgentConversationStep = z.infer<typeof adminAgentConversationStepSchema>;
export type AdminAgentConversationDetail = z.infer<typeof adminAgentConversationDetailSchema>;
