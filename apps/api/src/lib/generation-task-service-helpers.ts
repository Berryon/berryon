import {
  type CreditRecordType,
  type MembershipStatus,
  type MembershipTier,
  canUseModelWithMembership,
  getEffectiveMembershipTier,
  getMembershipEntitlements,
  getRequiredMembershipTierForModel,
} from "@repo/shared";
import { and, count, eq, inArray, isNull } from "drizzle-orm";
import type { ContentfulStatusCode } from "hono/utils/http-status";
import type { db } from "../db";
import { generationTasks, projects, user } from "../db/schema";
import { type CreditExecutor, reserveCredits } from "./credits-service";
import {
  type ProviderAvailabilityService,
  canExecuteGenerationTaskProvider,
} from "./image-provider-routing";

const ACTIVE_TASK_STATUSES: Array<(typeof generationTasks.$inferSelect)["status"]> = [
  "queued",
  "running",
];

export const BACKEND_ACTIVE_TASK_LIMIT = getMembershipEntitlements("free").maxActiveGenerationTasks;

type DbTransaction = Parameters<Parameters<typeof db.transaction>[0]>[0];
type ProviderAvailabilityParams = Parameters<typeof canExecuteGenerationTaskProvider>[1];

export class GenerationTaskSubmissionError extends Error {
  constructor(
    message: string,
    public readonly status: ContentfulStatusCode,
    public readonly code: string,
  ) {
    super(message);
    this.name = "GenerationTaskSubmissionError";
  }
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

export async function getGenerationMembershipEntitlementsTx(tx: DbTransaction, userId: string) {
  const [row] = await tx
    .select({
      membershipTier: user.membershipTier,
      membershipStatus: user.membershipStatus,
    })
    .from(user)
    .where(eq(user.id, userId))
    .for("update");

  if (!row) {
    throw new GenerationTaskSubmissionError("User not found", 404, "NOT_FOUND");
  }

  const tier = row.membershipTier as MembershipTier;
  const status = row.membershipStatus as MembershipStatus;
  const effectiveTier = getEffectiveMembershipTier({ tier, status });

  return {
    tier,
    status,
    effectiveTier,
    entitlements: getMembershipEntitlements(effectiveTier),
  };
}

export function assertCanUseGenerationTaskModel(params: {
  effectiveTier: MembershipTier;
  providerModel: string;
}) {
  if (canUseModelWithMembership(params.effectiveTier, params.providerModel)) return;

  const requiredTier = getRequiredMembershipTierForModel(params.providerModel);
  throw new GenerationTaskSubmissionError(
    `Model ${params.providerModel} requires ${requiredTier} membership`,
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
