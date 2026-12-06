import type { GenerationExecutionEngine, GenerationExecutionSpec } from "@repo/generation-core";
import {
  assertMagi2Generation,
  type CreditRecordType,
  canUseModelWithPlan,
  ERROR_CODES,
  type GenerateImage,
  type GenerateVideoTaskRequest,
  getEffectivePlanTier,
  getImageModelConfig,
  getPlanEntitlements,
  getRequiredPlanTierForModel,
  getVideoModelConfig,
  MAGI_2_MODEL_ID,
  Magi2RequestError,
  type PlanTier,
  type SubscriptionStatus,
} from "@repo/shared";
import { and, count, eq, gt, inArray, isNull } from "drizzle-orm";
import type { ContentfulStatusCode } from "hono/utils/http-status";
import type { db } from "../db";
import { generationTasks, projects, user } from "../db/schema";
import { buildApimartMidjourneyBody } from "./apimart-midjourney-adapter";
import { type CreditExecutor, reserveCredits } from "./credits-service";
import {
  isPromptModerationEnabled,
  logModerationUnavailable,
  moderatePromptText,
  shouldFailClosed,
} from "./generation-prompt-moderation";
import {
  classifyGenerationPromptBlock,
  classifyNudityRequest,
  extractGenerationPromptTexts,
  extractRequestedPrompt,
} from "./generation-prompt-policy";
import type { GenerateImageParams } from "./generation-types";
import {
  canExecuteGenerationTaskProvider,
  type ProviderAvailabilityService,
} from "./image-provider-routing";
import { AI_GENERATION_LIMIT } from "./rate-limit";

const ACTIVE_TASK_STATUSES: Array<(typeof generationTasks.$inferSelect)["status"]> = [
  "queued",
  "running",
];

export const BACKEND_ACTIVE_TASK_LIMIT = getPlanEntitlements("free").maxActiveGenerationTasks;

type DbTransaction = Parameters<Parameters<typeof db.transaction>[0]>[0];
type ProviderAvailabilityParams = Parameters<typeof canExecuteGenerationTaskProvider>[1];

export class GenerationTaskSubmissionError extends Error {
  // Audit-only, and a private field on purpose: it must never serialize with the error, because the
  // HTTP response stays the generic "Not allowed" code and would otherwise reveal the category.
  readonly #auditReason: string | undefined;

  constructor(
    message: string,
    public readonly status: ContentfulStatusCode,
    public readonly code: string,
    public readonly details?: Record<string, unknown>,
    auditReason?: string,
  ) {
    super(message);
    this.name = "GenerationTaskSubmissionError";
    this.#auditReason = auditReason;
  }

  get auditReason(): string | undefined {
    return this.#auditReason;
  }
}

// The external Workflow materializer does not share this repository's Sharp renderer.
export function assertTextCompositionEngine(engine: GenerationExecutionEngine, hasText: boolean) {
  if (hasText && engine === "cloudflare_workflow") {
    throw new GenerationTaskSubmissionError(
      "Generate the artwork with clear space first. Once it is on the canvas, use its baseReferenceId and exactText with keepArtwork to typeset the finished PNG.",
      409,
      "TEXT_COMPOSITION_REQUIRES_BASE",
    );
  }
}

export function assertGenerationPromptAllowed(request: unknown): void {
  const category = classifyGenerationPromptBlock(request, isPromptModerationEnabled());
  if (category) {
    throw new GenerationTaskSubmissionError(
      "Not allowed",
      403,
      ERROR_CODES.GENERATION_CONTENT_BLOCKED,
      undefined,
      `${ERROR_CODES.GENERATION_CONTENT_BLOCKED}:${category}`,
    );
  }
}

function contentBlocked(auditCategory: string): GenerationTaskSubmissionError {
  return new GenerationTaskSubmissionError(
    "Not allowed",
    403,
    ERROR_CODES.GENERATION_CONTENT_BLOCKED,
    undefined,
    `${ERROR_CODES.GENERATION_CONTENT_BLOCKED}:${auditCategory}`,
  );
}

// The user's own words behind an Agent generation. The Agent rewrites a plain "naked woman" into a
// long "tasteful fine-art figure study" prompt, so the policy reviewer reads both together.
const MAX_INTENT_MODERATION_CHARS = 4000;

function policyReviewText(prompt: string, intentText: string | undefined): string {
  const intent = intentText?.trim().slice(0, MAX_INTENT_MODERATION_CHARS);
  return intent ? `User message:\n${intent}\n\nGeneration prompt:\n${prompt}` : prompt;
}

// Deterministic floor for when the policy reviewer could not answer: unambiguous nudity words in
// the requested prompt or in the user's own message.
function assertNudityFloor(request: unknown, intentText: string | undefined): void {
  const category =
    classifyNudityRequest(extractRequestedPrompt(request)) ??
    (intentText ? classifyNudityRequest(intentText) : null);
  if (category) throw contentBlocked(category);
}

export function assertMidjourneyPromptLength(request: GenerateImageParams): void {
  if (request.model !== "midjourney-v8.2") return;
  let body: ReturnType<typeof buildApimartMidjourneyBody>;
  try {
    body = buildApimartMidjourneyBody(request);
  } catch (error) {
    throw new GenerationTaskSubmissionError(
      error instanceof Error ? error.message : "Invalid provider request",
      400,
      "GENERATION_INPUT_STAGING_FAILED",
    );
  }
  // APIMart reports a below-1024-character limit. Version and size become native flags;
  // count optional controls conservatively too. Reference URLs remain separate fields.
  const prompt = [
    body.prompt,
    `--v ${body.version}`,
    `--ar ${body.size}`,
    body.negative_prompt && `--no ${body.negative_prompt}`,
    body.iw !== undefined && `--iw ${body.iw}`,
    body.hd && "--hd",
    body.raw && "--raw",
  ]
    .filter(Boolean)
    .join(" ");
  const limit = 1023;
  if (prompt.length > limit) {
    throw new GenerationTaskSubmissionError(
      `Midjourney v8.2 prompt is too long (${prompt.length}/${limit} characters). Shorten the prompt, Brand Kit, or Moodboard text.`,
      400,
      "MIDJOURNEY_PROMPT_TOO_LONG",
      { model: request.model, field: "prompt", length: prompt.length, limit },
    );
  }
}

export function assertImageGenerationParameters(
  request: Pick<GenerateImage, "model" | "referenceImages" | "numberOfImages">,
  executionSpec?: GenerationExecutionSpec | null,
): void {
  const model = getImageModelConfig(request.model);
  const limit = model?.maxReferenceImages;
  if (limit === undefined) return;
  const compiledInput = executionSpec?.adapterKind === "apimart-image" ? executionSpec.input : null;
  const count = Math.max(
    request.referenceImages?.length ?? 0,
    Array.isArray(compiledInput?.image_urls) ? compiledInput.image_urls.length : 0,
  );
  if (count > limit) {
    throw new GenerationTaskSubmissionError(
      `Model ${model.name} supports at most ${limit} reference images, including Brand Kit and Moodboard references. Remove references before generating.`,
      400,
      "INVALID_IMAGE_PARAMETERS",
      { model: request.model, field: "referenceImages", count, limit },
    );
  }
  const imageLimit = model.supportsN ? model.maxImages : 1;
  if (
    [request.numberOfImages ?? 1, compiledInput?.n ?? 1].some(
      (count) =>
        typeof count !== "number" || !Number.isInteger(count) || count < 1 || count > imageLimit,
    )
  ) {
    throw new GenerationTaskSubmissionError(
      `Model ${model.name} supports at most ${imageLimit} image per request.`,
      400,
      "INVALID_IMAGE_PARAMETERS",
      { model: request.model, field: "numberOfImages", limit: imageLimit },
    );
  }
}

/**
 * Review requested content and exclusions together, in context with the user's own message when an
 * Agent wrote the prompt. Keep network calls outside transactions. The provider endpoint and the
 * written-policy reviewer run in parallel; the dictionary only stands in for a reviewer that did not
 * answer.
 *
 * A moderation outage allows the prompt by default (see shouldFailClosed) so one provider incident
 * cannot stop all generation; the outage is logged and alerted either way.
 */
export async function assertGenerationPromptModerated(
  request: unknown,
  intentText?: string,
): Promise<void> {
  if (!isPromptModerationEnabled()) {
    // The lexical prompt check already ran in assertGenerationPromptAllowed; cover the user's words.
    if (intentText) assertNudityFloor({}, intentText);
    return;
  }
  for (const text of extractGenerationPromptTexts(request, "moderation")) {
    if (text.trim().length === 0) continue;
    const outcome = await moderatePromptText(text, policyReviewText(text, intentText));
    if (outcome.kind === "blocked") throw contentBlocked(`moderation_${outcome.verdict}`);
    if (outcome.kind === "clear") {
      if (!outcome.policyReviewed) assertNudityFloor(request, intentText);
      continue;
    }
    logModerationUnavailable("prompt", outcome.reason);
    const category = classifyGenerationPromptBlock(request);
    if (category) throw contentBlocked(category);
    assertNudityFloor(request, intentText);
    if (shouldFailClosed()) throw contentBlocked("moderation_unavailable");
  }
}

export function assertVideoGenerationParameters(
  request: Omit<GenerateVideoTaskRequest, "projectId">,
) {
  const model = getVideoModelConfig(request.model);
  const reject = (field: string, message: string, supported?: readonly unknown[]) => {
    throw new GenerationTaskSubmissionError(message, 400, "INVALID_VIDEO_PARAMETERS", {
      model: request.model,
      field,
      ...(supported ? { supported } : {}),
    });
  };
  if (!model) reject("model", `Unknown video model: ${request.model}`);
  if (request.model === MAGI_2_MODEL_ID) {
    try {
      assertMagi2Generation(request);
    } catch (error) {
      if (!(error instanceof Magi2RequestError)) throw error;
      reject(error.field, error.message);
    }
  } else if (
    request.referenceVideos?.length ||
    request.referenceAudios?.length ||
    request.referenceVideoSeconds?.length ||
    request.referenceAudioSeconds?.length
  ) {
    reject("referenceVideos", `Model ${model.name} does not accept reference video or audio`);
  }
  if (!model.supportedDurations.includes(request.duration)) {
    reject(
      "duration",
      `Model ${model.name} does not support duration ${request.duration}. Supported durations: ${model.supportedDurations.join(", ")} seconds.`,
      model.supportedDurations,
    );
  }
  if (
    request.model !== MAGI_2_MODEL_ID &&
    !model.supportedAspectRatios.includes(request.aspectRatio)
  ) {
    reject(
      "aspectRatio",
      `Model ${model.name} does not support aspect ratio ${request.aspectRatio}. Supported aspect ratios: ${model.supportedAspectRatios.join(", ")}.`,
      model.supportedAspectRatios,
    );
  }
  if ((request.referenceImages?.length ?? 0) > (model.maxReferenceImages ?? 1)) {
    reject(
      "referenceImages",
      `Model ${model.name} supports at most ${model.maxReferenceImages ?? 1} reference images.`,
    );
  }
  const referenceAssets = request.referenceAssets ?? [];
  if (referenceAssets.length > (model.maxReferenceImages ?? 1)) {
    reject(
      "referenceAssets",
      `Model ${model.name} supports at most ${model.maxReferenceImages ?? 1} reference images.`,
    );
  }
  if ((request.startImage || request.endImage) && referenceAssets.length) {
    reject("referenceAssets", "Frame generation cannot include private-avatar references");
  }
  if (request.referenceImages?.length && referenceAssets.length) {
    reject(
      "referenceAssets",
      "Private-avatar references cannot be combined with uploaded reference images",
    );
  }
  if (model.maxReferenceImages === 0 && referenceAssets.length) {
    reject("referenceAssets", "This model currently supports text-to-video only");
  }
  if ((request.startImage || request.endImage) && request.referenceImages?.length) {
    reject("referenceImages", "Frame generation cannot include referenceImages");
  }
  if (
    model.maxReferenceImages === 0 &&
    (request.startImage || request.endImage || request.videoInputMode)
  ) {
    reject("videoInputMode", "This model currently supports text-to-video only");
  }
  const usesStartEndFrames = request.videoInputMode === "start-end" || Boolean(request.endImage);
  if (usesStartEndFrames && !model.supportsStartEndFrames) {
    reject("videoInputMode", `Model ${model.name} does not support start/end frame generation`);
  }
  if (usesStartEndFrames && (!request.startImage || !request.endImage)) {
    reject("startImage", "Start/end frame generation requires both startImage and endImage");
  }
  if (request.resolution && !model.supportedResolutions?.includes(request.resolution)) {
    reject(
      "resolution",
      `Model ${model.name} does not support resolution ${request.resolution}. Supported resolutions: ${model.supportedResolutions?.join(", ") || "omit resolution"}.`,
      model.supportedResolutions,
    );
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

// Call after getGenerationPlanEntitlementsTx locks the user row. All entrypoints and
// instances share this budget; completed, cancelled and soft-deleted tasks still count.
export async function assertGenerationSubmissionRateLimitTx(
  tx: DbTransaction,
  userId: string,
  requestedCount = 1,
) {
  if (requestedCount === 0) return;
  const [{ value }] = await tx
    .select({ value: count() })
    .from(generationTasks)
    .where(
      and(
        eq(generationTasks.userId, userId),
        gt(generationTasks.createdAt, new Date(Date.now() - AI_GENERATION_LIMIT.windowMs)),
      ),
    );
  if (value + requestedCount > AI_GENERATION_LIMIT.maxRequests) {
    throw new GenerationTaskSubmissionError(
      "Too many generation requests. Try again later.",
      429,
      ERROR_CODES.RATE_LIMITED,
    );
  }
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
    { modelId: params.providerModel, requiredTier },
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
