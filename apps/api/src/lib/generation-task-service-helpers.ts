import type { GenerationExecutionSpec } from "@repo/generation-core";
import {
  assertHappyWanGeneration,
  assertMagi2Generation,
  assertMuseVideo2Generation,
  type BalanceLedgerType,
  BERRYON_ACCOUNT_LIMITS,
  ERROR_CODES,
  type GenerateImage,
  type GenerateVideoTaskRequest,
  getActivePricingTariffs,
  getImageModelConfig,
  getVideoModelConfig,
  HappyWanRequestError,
  isCatalogVideoModelId,
  isGenerationModelPaused,
  isHappyWanModel,
  isRetiredModel,
  MAGI_2_MODEL_ID,
  Magi2RequestError,
  MUSE_VIDEO_2_MODEL_ID,
  MuseVideo2RequestError,
  mediaKeyRequiredMessage,
  NANO_BANANA_3_MODEL_ID,
  PixVerseError,
  type PriceQuote,
  type PricingTariffSnapshot,
  resolvePixVerse,
} from "@repo/shared";
import { and, count, eq, gt, inArray, isNull, sql } from "drizzle-orm";
import type { ContentfulStatusCode } from "hono/utils/http-status";
import type { db } from "../db";
import { generationTasks, projects, user } from "../db/schema";
import { env } from "../env";
import {
  buildApimartMidjourneyBody,
  canApimartMidjourneyExecuteModel,
} from "./apimart-midjourney-adapter";
import {
  type BalanceExecutor,
  isInsufficientBalanceError,
  markZeroReservation,
  reserveForTask,
} from "./balance-service";
import {
  catalogEntryToVideoModelConfig,
  resolveApiCatalogVideoEntry,
  resolveCatalogVideoAspectRatio,
  resolveCatalogVideoResolution,
} from "./catalog-video-model";
import { keyRequiredCode } from "./desktop-cloud-session";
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
  getMissingMediaKey,
  type ProviderAvailabilityService,
} from "./image-provider-routing";
import { getActiveMediaByok } from "./media-byok-context";
import { rateTableVersion } from "./pricing-tariffs-loader";
import { AI_GENERATION_LIMIT, resolveRateLimit } from "./rate-limit";
import { isSelfHostMode } from "./self-host-mode";

const ACTIVE_TASK_STATUSES: Array<(typeof generationTasks.$inferSelect)["status"]> = [
  "queued",
  "running",
];

export const BACKEND_ACTIVE_TASK_LIMIT = BERRYON_ACCOUNT_LIMITS.maxActiveGenerationTasks;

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
  if (!request.model || !canApimartMidjourneyExecuteModel(request.model)) return;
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
  if (request.model !== "midjourney-v8.2") return;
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

export function retiredModelError(model?: string) {
  return new GenerationTaskSubmissionError(
    "This model is no longer available. Choose another model.",
    400,
    "MODEL_RETIRED",
    model ? { model } : undefined,
  );
}

export function assertModelNotRetired(model: string) {
  if (isRetiredModel(model)) throw retiredModelError(model);
}

export function assertImageGenerationParameters(
  request: Pick<GenerateImage, "model" | "referenceImages" | "numberOfImages" | "imageSize">,
  executionSpec?: GenerationExecutionSpec | null,
  provider?: "fal" | "apimart",
): void {
  assertModelNotRetired(request.model);
  const model = getImageModelConfig(request.model);
  const limit =
    provider === "fal" && request.model === "seedream-5-lite" ? 10 : model?.maxReferenceImages;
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
  const imageLimit =
    request.model === NANO_BANANA_3_MODEL_ID && request.imageSize === "8K"
      ? 1
      : model.supportsN
        ? model.maxImages
        : 1;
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
 * Review prompts and exclusions with the user's message for Agent requests. Run provider and
 * policy checks in parallel outside transactions. Use the dictionary when the reviewer fails
 * to answer. Outages alert either way and allow by default unless shouldFailClosed applies.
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
  tariffs?: PricingTariffSnapshot | null,
  options: { skipPauseCheck?: boolean } = {},
) {
  assertModelNotRetired(request.model);
  const snapshot = tariffs === undefined ? getActivePricingTariffs() : tariffs;
  const isCatalogModel = isCatalogVideoModelId(request.model);
  const catalogResolution = isCatalogModel
    ? resolveApiCatalogVideoEntry(request.model, snapshot)
    : null;
  const rawCatalogEntry = catalogResolution?.model ?? null;
  const catalogEntry = catalogResolution?.available ? catalogResolution.model : null;
  const model = catalogEntry
    ? catalogEntryToVideoModelConfig(catalogEntry)
    : rawCatalogEntry
      ? catalogEntryToVideoModelConfig(rawCatalogEntry)
      : getVideoModelConfig(request.model);
  const reject = (field: string, message: string, supported?: readonly unknown[]): never => {
    throw new GenerationTaskSubmissionError(message, 400, "INVALID_VIDEO_PARAMETERS", {
      model: request.model,
      field,
      ...(supported ? { supported } : {}),
    });
  };
  if (isCatalogModel && !rawCatalogEntry) {
    reject("model", `Video model ${request.model} is not available`);
  }
  if (isCatalogModel && rawCatalogEntry) {
    const routes = new Set([`apimart/${request.model}`]);
    if (rawCatalogEntry.upstreamModel) routes.add(`apimart/${rawCatalogEntry.upstreamModel}`);
    const routePaused = env.GENERATION_PAUSED_MODELS?.split(",").some((entry) =>
      routes.has(entry.trim()),
    );
    if (!catalogEntry || routePaused) {
      throw new GenerationTaskSubmissionError(
        "This model is temporarily unavailable.",
        503,
        "MODEL_PROVIDER_UNAVAILABLE",
      );
    }
  }
  if (!model) reject("model", `Unknown video model: ${request.model}`);
  const routePaused = `${model.provider}/${request.model}`;
  if (
    !options.skipPauseCheck &&
    !isSelfHostMode() &&
    !isCatalogModel &&
    (isGenerationModelPaused(
      { modelId: request.model, provider: model.provider, providerModel: request.model },
      snapshot,
    ) ||
      env.GENERATION_PAUSED_MODELS?.split(",").some((entry) => entry.trim() === routePaused))
  ) {
    throw new GenerationTaskSubmissionError(
      "This model is temporarily unavailable.",
      503,
      "MODEL_PROVIDER_UNAVAILABLE",
    );
  }
  if (request.model === "kling-v4.5-preview") {
    if (request.audio !== undefined || request.generateAudio !== undefined)
      reject("audio", "Kling 4.5 always generates audio");
    if (request.referenceAssets?.length || request.videoInputMode === "reference")
      reject("videoInputMode", "Use a first frame or first and last frames");
  }
  if (request.model === "pixverse-v7") {
    try {
      resolvePixVerse(request);
    } catch (error) {
      if (!(error instanceof PixVerseError)) throw error;
      reject(error.field, error.message);
    }
  }
  if (request.model === MAGI_2_MODEL_ID) {
    try {
      assertMagi2Generation(request);
    } catch (error) {
      if (!(error instanceof Magi2RequestError)) throw error;
      reject(error.field, error.message);
    }
  } else if (request.model === MUSE_VIDEO_2_MODEL_ID) {
    try {
      assertMuseVideo2Generation(request);
    } catch (error) {
      if (!(error instanceof MuseVideo2RequestError)) throw error;
      reject(error.field, error.message);
    }
  } else if (isHappyWanModel(request.model)) {
    try {
      assertHappyWanGeneration(request);
    } catch (error) {
      if (!(error instanceof HappyWanRequestError)) throw error;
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
  const duration = request.duration ?? (catalogEntry ? catalogEntry.defaultDuration : undefined);
  if (duration === undefined || !model.supportedDurations.includes(duration)) {
    reject(
      "duration",
      `Model ${model.name} does not support duration ${String(duration)}. Supported durations: ${model.supportedDurations.join(", ")} seconds.`,
      model.supportedDurations,
    );
  }
  if (catalogEntry) {
    if (resolveCatalogVideoAspectRatio(catalogEntry, request.aspectRatio) === null) {
      reject(
        "aspectRatio",
        `Model ${model.name} does not support aspect ratio ${String(request.aspectRatio)}. Supported aspect ratios: ${model.supportedAspectRatios.join(", ")}.`,
        model.supportedAspectRatios,
      );
    }
  } else if (
    request.model !== "pixverse-v7" &&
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
  const usesStartEndFrames =
    request.videoInputMode === "start-end" ||
    (Boolean(request.endImage) && !isHappyWanModel(request.model));
  if (usesStartEndFrames && !model.supportsStartEndFrames) {
    reject("videoInputMode", `Model ${model.name} does not support start/end frame generation`);
  }
  if (usesStartEndFrames && (!request.startImage || !request.endImage)) {
    reject("startImage", "Start/end frame generation requires both startImage and endImage");
  }
  if (catalogEntry) {
    if (resolveCatalogVideoResolution(catalogEntry, request.resolution) === null) {
      reject(
        "resolution",
        `Model ${model.name} does not support resolution ${String(request.resolution)}. Supported resolutions: ${model.supportedResolutions?.join(", ") || "omit resolution"}.`,
        model.supportedResolutions,
      );
    }
  } else if (request.resolution && !model.supportedResolutions?.includes(request.resolution)) {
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
  requestedCount?: number;
}) {
  const label = input.limit === 1 ? "task" : "tasks";
  return new GenerationTaskSubmissionError(
    `You can have ${input.limit} active generation ${label}. Queued and running generations both count. Wait for one to finish.`,
    429,
    ERROR_CODES.ACTIVE_GENERATION_LIMIT_REACHED,
    {
      limit: input.limit,
      activeCount: input.activeCount,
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

export async function assertGenerationSubmissionRateAndActiveLimitTx(
  tx: DbTransaction,
  userId: string,
  requestedCount = 1,
) {
  const generationLimit = resolveRateLimit("ai-generation", AI_GENERATION_LIMIT);
  const windowStart = new Date(Date.now() - generationLimit.windowMs).toISOString();
  const [counts] = await tx.execute<{ recent_count: number; active_count: number }>(sql`
    SELECT
      (
        SELECT count(*)::int
        FROM ${generationTasks}
        WHERE ${generationTasks.userId} = ${userId}
          AND ${generationTasks.createdAt} > ${windowStart}::timestamptz
      ) AS recent_count,
      (
        SELECT count(*)::int
        FROM ${generationTasks}
        WHERE ${generationTasks.userId} = ${userId}
          AND ${inArray(generationTasks.status, ACTIVE_TASK_STATUSES)}
          AND ${generationTasks.deletedAt} IS NULL
      ) AS active_count
  `);
  const recentCount = Number(counts?.recent_count ?? 0);
  if (requestedCount > 0 && recentCount + requestedCount > generationLimit.maxRequests) {
    throw new GenerationTaskSubmissionError(
      "Too many generation requests. Try again later.",
      429,
      ERROR_CODES.RATE_LIMITED,
    );
  }
  return Number(counts?.active_count ?? 0);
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
  const generationLimit = resolveRateLimit("ai-generation", AI_GENERATION_LIMIT);
  const [{ value }] = await tx
    .select({ value: count() })
    .from(generationTasks)
    .where(
      and(
        eq(generationTasks.userId, userId),
        gt(generationTasks.createdAt, new Date(Date.now() - generationLimit.windowMs)),
      ),
    );
  if (value + requestedCount > generationLimit.maxRequests) {
    throw new GenerationTaskSubmissionError(
      "Too many generation requests. Try again later.",
      429,
      ERROR_CODES.RATE_LIMITED,
    );
  }
}

/**
 * Locks the submitting user's row so concurrent submissions serialize on the
 * active-task check and the balance reservation.
 */
export async function lockUserForGenerationTx(tx: DbTransaction, userId: string) {
  const [row] = await tx
    .select({ id: user.id })
    .from(user)
    .where(eq(user.id, userId))
    .for("update");
  if (!row) {
    throw new GenerationTaskSubmissionError("User not found", 404, "NOT_FOUND");
  }
}

export { rateTableVersion };

/**
 * Debits the task's quote from the balance. Self-host mode has no balance, so
 * the task is marked reserved at $0 and runs without a charge.
 */
export async function reserveTaskChargeTx(
  tx: BalanceExecutor,
  params: {
    userId: string;
    taskId: string;
    amountMicroUsd: number;
    type: BalanceLedgerType;
    metadata?: Record<string, unknown>;
  },
  pricing: { pricingVersion: string; quote: PriceQuote | null },
) {
  if (isSelfHostMode()) {
    await markZeroReservation(tx, params.taskId);
    return;
  }
  try {
    const provider =
      typeof params.metadata?.provider === "string" ? params.metadata.provider : undefined;
    const providerModel =
      typeof params.metadata?.providerModel === "string"
        ? params.metadata.providerModel
        : undefined;
    const route = `${provider}/${providerModel}`;
    const catalogUpstream =
      providerModel && isCatalogVideoModelId(providerModel)
        ? providerModel.slice("catalog-".length)
        : undefined;
    const activeTariffs = getActivePricingTariffs();
    const routePaused = env.GENERATION_PAUSED_MODELS?.split(",").some((entry) => {
      const paused = entry.trim();
      return (
        paused === route ||
        (catalogUpstream !== undefined && paused === `${provider}/${catalogUpstream}`)
      );
    });
    if (
      routePaused ||
      isGenerationModelPaused({ modelId: providerModel, provider, providerModel }, activeTariffs) ||
      (catalogUpstream !== undefined &&
        isGenerationModelPaused(
          { modelId: providerModel, provider, providerModel: catalogUpstream },
          activeTariffs,
        ))
    ) {
      throw new GenerationTaskSubmissionError(
        "This model is temporarily unavailable.",
        503,
        "MODEL_PROVIDER_UNAVAILABLE",
      );
    }
    if (
      !pricing.quote ||
      pricing.quote.microUsd !== params.amountMicroUsd ||
      pricing.pricingVersion !== rateTableVersion()
    ) {
      throw new GenerationTaskSubmissionError(
        "Price changed. Please confirm again.",
        409,
        "QUOTE_CHANGED",
      );
    }
    if (params.amountMicroUsd <= 0) {
      throw new GenerationTaskSubmissionError(
        "Invalid generation price",
        503,
        "PRICING_UNAVAILABLE",
      );
    }
    await reserveForTask(
      {
        ...params,
        metadata: {
          ...params.metadata,
          pricingVersion: pricing.pricingVersion,
          ...(activeTariffs ? { tariffRevision: activeTariffs.revision } : {}),
          ...(env.SENTRY_RELEASE ? { pricingRelease: env.SENTRY_RELEASE } : {}),
          quotedMicroUsd: params.amountMicroUsd,
          estimatedSupplierMicroUsd: pricing.quote.supplierMicroUsd,
        },
      },
      tx,
    );
  } catch (error) {
    if (isInsufficientBalanceError(error)) {
      throw new GenerationTaskSubmissionError(
        "Insufficient balance to submit generation task",
        402,
        ERROR_CODES.INSUFFICIENT_BALANCE,
        {
          requiredMicroUsd: error.requiredMicroUsd,
          balanceMicroUsd: error.balanceMicroUsd,
        },
      );
    }
    throw error;
  }
}

export function assertCanExecuteGenerationTaskProvider(
  aiService: ProviderAvailabilityService,
  params: ProviderAvailabilityParams,
) {
  const blocked = getActiveMediaByok()?.blockedProviders?.[params.provider];
  if (blocked) throw new GenerationTaskSubmissionError(blocked, 503, "MODEL_PROVIDER_UNAVAILABLE");
  if (canExecuteGenerationTaskProvider(aiService, params)) return;

  const missingKey = getMissingMediaKey(params);
  if (missingKey)
    throw new GenerationTaskSubmissionError(
      mediaKeyRequiredMessage(missingKey.provider),
      422,
      keyRequiredCode(ERROR_CODES.MEDIA_KEY_REQUIRED),
      missingKey,
    );

  throw new GenerationTaskSubmissionError(
    `Model ${params.providerModel} is not available with the current provider configuration`,
    503,
    "MODEL_PROVIDER_UNAVAILABLE",
  );
}
