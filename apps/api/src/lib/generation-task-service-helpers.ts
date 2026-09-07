import {
  type CreditRecordType,
  canUseModelWithPlan,
  ERROR_CODES,
  getEffectivePlanTier,
  getPlanEntitlements,
  getRequiredPlanTierForModel,
  type PlanTier,
  type SubscriptionStatus,
} from "@repo/shared";
import { and, count, eq, inArray, isNull } from "drizzle-orm";
import type { ContentfulStatusCode } from "hono/utils/http-status";
import type { db } from "../db";
import { generationTasks, projects, user } from "../db/schema";
import { type CreditExecutor, reserveCredits } from "./credits-service";
import {
  canExecuteGenerationTaskProvider,
  type ProviderAvailabilityService,
} from "./image-provider-routing";

const ACTIVE_TASK_STATUSES: Array<(typeof generationTasks.$inferSelect)["status"]> = [
  "queued",
  "running",
];

export const BACKEND_ACTIVE_TASK_LIMIT = getPlanEntitlements("free").maxActiveGenerationTasks;

type DbTransaction = Parameters<Parameters<typeof db.transaction>[0]>[0];
type ProviderAvailabilityParams = Parameters<typeof canExecuteGenerationTaskProvider>[1];

export class GenerationTaskSubmissionError extends Error {
  constructor(
    message: string,
    public readonly status: ContentfulStatusCode,
    public readonly code: string,
    public readonly details?: Record<string, unknown>,
  ) {
    super(message);
    this.name = "GenerationTaskSubmissionError";
  }
}

export function createActiveGenerationLimitError(input: {
  limit: number;
  activeCount: number;
  upgradeAvailable: boolean;
  requestedCount?: number;
}) {
  const label = input.limit === 1 ? "task" : "tasks";
  return new GenerationTaskSubmissionError(
    `Your plan allows ${input.limit} active generation ${label}. Queued and running generations both count. Wait for one to finish or upgrade your plan.`,
    429,
    ERROR_CODES.ACTIVE_GENERATION_LIMIT_REACHED,
    {
      limit: input.limit,
      activeCount: input.activeCount,
      upgradeAvailable: input.upgradeAvailable,
      ...(input.requestedCount !== undefined ? { requestedCount: input.requestedCount } : {}),
    },
  );
}

export async function assertProjectAccessTx(
  tx: DbTransaction,
  params: {
    projectId: string;
    userId: string;
  },
) {
  const [project] = await tx
    .select({ id: projects.id, userId: projects.userId })
    .from(projects)
    .where(and(eq(projects.id, params.projectId), isNull(projects.deletedAt)));

  if (!project) {
    throw new GenerationTaskSubmissionError("Project not found", 404, "NOT_FOUND");
  }

  if (project.userId !== params.userId) {
    throw new GenerationTaskSubmissionError(
      "You don't have access to this project",
      403,
      "FORBIDDEN",
    );
  }
}

export async function getActiveTaskCountTx(tx: DbTransaction, userId: string) {
  const [{ value: activeTaskCount }] = await tx
    .select({ value: count() })
    .from(generationTasks)
    .where(
      and(
        eq(generationTasks.userId, userId),
        inArray(generationTasks.status, ACTIVE_TASK_STATUSES),
        isNull(generationTasks.deletedAt),
      ),
    );

  return activeTaskCount;
}

export async function getGenerationPlanEntitlementsTx(tx: DbTransaction, userId: string) {
  const [row] = await tx
    .select({
      planTier: user.planTier,
      subscriptionStatus: user.subscriptionStatus,
    })
    .from(user)
    .where(eq(user.id, userId))
    .for("update");

  if (!row) {
    throw new GenerationTaskSubmissionError("User not found", 404, "NOT_FOUND");
  }

  const tier = row.planTier as PlanTier;
  const status = row.subscriptionStatus as SubscriptionStatus;
  const effectiveTier = getEffectivePlanTier({ tier, status });

  return {
    tier,
    status,
    effectiveTier,
    entitlements: getPlanEntitlements(effectiveTier),
  };
}

export function assertCanUseGenerationTaskModel(params: {
  effectiveTier: PlanTier;
  providerModel: string;
}) {
  if (canUseModelWithPlan(params.effectiveTier, params.providerModel)) return;

  const requiredTier = getRequiredPlanTierForModel(params.providerModel);
  throw new GenerationTaskSubmissionError(
    `Model ${params.providerModel} requires the ${requiredTier} plan`,
    402,
    "SUBSCRIPTION_REQUIRED",
  );
}

export async function reserveCreditsForTaskTx(
  tx: CreditExecutor,
  params: {
    userId: string;
    taskId: string;
    amount: number;
    type: CreditRecordType;
    metadata?: Record<string, unknown>;
  },
) {
  await reserveCredits(
    {
      userId: params.userId,
      amount: params.amount,
      type: params.type,
      taskId: params.taskId,
      metadata: params.metadata,
    },
    tx,
  );
}

export function assertCanExecuteGenerationTaskProvider(
  aiService: ProviderAvailabilityService,
  params: ProviderAvailabilityParams,
) {
  if (canExecuteGenerationTaskProvider(aiService, params)) return;

  throw new GenerationTaskSubmissionError(
    `Model ${params.providerModel} is not available with the current provider configuration`,
    503,
    "MODEL_PROVIDER_UNAVAILABLE",
  );
}
