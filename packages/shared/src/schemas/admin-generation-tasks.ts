import { z } from "zod";
import { PLAN_TIERS, SUBSCRIPTION_STATUSES } from "../config/plans";
import {
  generationTaskCreditsReservationStatusSchema,
  generationTaskResultSchema,
  generationTaskSourceSchema,
  generationTaskStatusSchema,
} from "./generation-task";

const isoDateTimeSchema = z.string().datetime({ offset: true });
const requiredUnknownSchema: z.ZodType<unknown> = z
  .unknown()
  .refine((value) => value !== undefined, "Required");

export const ADMIN_GENERATION_TASK_BATCH_SEARCH_LIMIT = 100;

export function splitAdminGenerationTaskSearch(value: string): string[] {
  return value
    .split(/[,\r\n]+/)
    .map((part) => part.trim())
    .filter(Boolean);
}

const searchSchema = z
  .string()
  .trim()
  .min(1)
  .max(10_000)
  .refine(
    (value) => splitAdminGenerationTaskSearch(value).length > 0,
    "Search must contain at least one value",
  )
  .refine(
    (value) =>
      splitAdminGenerationTaskSearch(value).length <= ADMIN_GENERATION_TASK_BATCH_SEARCH_LIMIT,
    `Search accepts at most ${ADMIN_GENERATION_TASK_BATCH_SEARCH_LIMIT} values`,
  );

export const adminGenerationTaskListInputSchema = z.object({
  page: z.number().int().positive().default(1),
  limit: z.number().int().positive().max(100).default(20),
  search: searchSchema.optional(),
  status: generationTaskStatusSchema.optional(),
  source: generationTaskSourceSchema.optional(),
});

export const adminGenerationTaskDetailInputSchema = z.object({
  taskId: z.string().uuid(),
});

const adminGenerationTaskUserSchema = z.object({
  id: z.string().min(1),
  name: z.string(),
  email: z.string().email(),
  planTier: z.enum(PLAN_TIERS),
  subscriptionStatus: z.enum(SUBSCRIPTION_STATUSES),
  banned: z.boolean(),
  createdAt: isoDateTimeSchema,
  latestLoginIp: z.string().nullable(),
  latestLoginIpBlocked: z.boolean(),
});

export const adminGenerationTaskSummarySchema = z.object({
  id: z.string().uuid(),
  operation: z.string().min(1),
  source: generationTaskSourceSchema,
  status: generationTaskStatusSchema,
  provider: z.string().min(1),
  providerModel: z.string().min(1),
  providerTaskId: z.string().nullable(),
  providerRequestIds: z.array(z.string().min(1)),
  creditsReserved: z.number().int().nonnegative(),
  creditsReservationStatus: generationTaskCreditsReservationStatusSchema,
  inputPreview: z.string().nullable(),
  results: z.array(generationTaskResultSchema),
  errorMessage: z.string().nullable(),
  deletedAt: isoDateTimeSchema.nullable(),
  createdAt: isoDateTimeSchema,
  startedAt: isoDateTimeSchema.nullable(),
  finishedAt: isoDateTimeSchema.nullable(),
  user: adminGenerationTaskUserSchema,
});

export const adminGenerationTaskAttemptSchema = z.object({
  id: z.string().uuid(),
  number: z.number().int().positive(),
  status: z.string().min(1),
  providerRequestId: z.string().nullable(),
  errorMessage: z.string().nullable(),
  createdAt: isoDateTimeSchema,
});

export const adminGenerationTaskListResponseSchema = z.object({
  tasks: z.array(adminGenerationTaskSummarySchema),
  pagination: z.object({
    page: z.number().int().positive(),
    limit: z.number().int().positive().max(100),
    total: z.number().int().nonnegative(),
  }),
});

export const adminGenerationTaskDetailSchema = z.object({
  task: adminGenerationTaskSummarySchema.extend({
    requestPayload: requiredUnknownSchema,
    creditsFromDaily: z.number().int().nonnegative(),
    creditsFromSubscription: z.number().int().nonnegative(),
    creditsFromPermanent: z.number().int().nonnegative(),
    errorCode: z.string().nullable(),
    executionEngine: z.enum(["legacy_worker", "cloudflare_workflow"]),
    executionPhase: z.string().nullable(),
  }),
  attempts: z.array(adminGenerationTaskAttemptSchema),
});

export type AdminGenerationTaskListInput = z.infer<typeof adminGenerationTaskListInputSchema>;
export type AdminGenerationTaskSummary = z.infer<typeof adminGenerationTaskSummarySchema>;
export type AdminGenerationTaskListResponse = z.infer<typeof adminGenerationTaskListResponseSchema>;
export type AdminGenerationTaskDetail = z.infer<typeof adminGenerationTaskDetailSchema>;
