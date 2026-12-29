import { createHash } from "node:crypto";
import { zValidator } from "@hono/zod-validator";
import {
  countVideoReferenceImages,
  ERROR_CODES,
  marketingPrivateAvatarVideoGenerateSchema,
  marketingVideoGenerateSchema,
  quoteVideoMicroUsd,
} from "@repo/shared";
import { Hono } from "hono";
import {
  isApimartPrivateAvatarConfigured,
  reviewPrivateAvatar,
} from "../../lib/apimart-private-avatar";
import { getBalanceMicroUsd } from "../../lib/balance-service";
import { isDesktopCloud } from "../../lib/desktop-cloud-session";
import {
  GenerationTaskSubmissionError,
  replayPrivateAvatarTask,
  submitGenerationTask,
} from "../../lib/generation-task-service";
import { getSessionOrMock } from "../../lib/mock-session";
import { preloadPricingTariffsForCatalog } from "../../lib/pricing-catalog-preload";
import { refreshPricingTariffsIfStale } from "../../lib/pricing-tariffs-loader";
import { err, errors, ok } from "../../lib/response";
import { isSelfHostMode } from "../../lib/self-host-mode";
import "../../services/types";
import { checkAIRateLimit, generationApprovalSchema } from "../ai-images/helpers";
import { validateMarketingToolUrls } from "./task-response";

const PRIVATE_AVATAR_REFUSED_MESSAGE =
  "These photos were rejected by the private-likeness review. Use clear, front-facing photos of people you have permission to feature, then try again.";
const PRIVATE_AVATAR_TIMEOUT_MESSAGE =
  "The private-likeness review is still processing. Try again in a moment.";
const PRIVATE_AVATAR_PROVIDER_ERROR_MESSAGE =
  "The private-likeness review could not be completed. Try again in a moment.";

const videoSchema = marketingVideoGenerateSchema.safeExtend(generationApprovalSchema.shape);
const marketingPrivateAvatarVideoRequestSchema =
  marketingPrivateAvatarVideoGenerateSchema.safeExtend(generationApprovalSchema.shape);

export default new Hono()
  .post("/", preloadPricingTariffsForCatalog, zValidator("json", videoSchema), async (c) => {
    const session = await getSessionOrMock(c);
    if (!session) return errors.unauthorized(c);
    const rateLimitError = checkAIRateLimit(c, session.user.id);
    if (rateLimitError) return rateLimitError;
    try {
      const data = c.req.valid("json");
      const { approvedMicroUsd, toolSlug, ...request } = data;
      const referenceImages = request.referenceImages?.length ? request.referenceImages : undefined;
      const task = await submitGenerationTask(
        {
          type: "video_generate",
          userId: session.user.id,
          projectId: null,
          aiService: c.var.aiService,
          source: "marketing_tool",
          metadata: { marketingTool: { toolSlug: toolSlug ?? "model-generator" } },
          request: {
            ...request,
            referenceImages,
            // An explicit mode wins: reference media without images (MAGI-2) still sends
            // "reference", and first-frame/start-end keep their own mode.
            videoInputMode: request.videoInputMode ?? (referenceImages ? "reference" : undefined),
          },
        },
        { idempotencyKey: c.req.header("idempotency-key"), approvedMicroUsd, approvalIsCap: true },
      );
      return ok(c, { task }, 201);
    } catch (error) {
      if (error instanceof GenerationTaskSubmissionError) {
        return err(c, error.status, error.message, error.code, undefined, error.details);
      }
      return errors.internal(c, "Failed to submit video generation");
    }
  })
  .post(
    "/private-avatar",
    zValidator("json", marketingPrivateAvatarVideoRequestSchema),
    async (c) => {
      const session = await getSessionOrMock(c);
      if (!session) return errors.unauthorized(c);

      const { approvedMicroUsd, ...data } = c.req.valid("json");
      const idempotencyKey = c.req.header("idempotency-key");
      if (isDesktopCloud())
        return err(
          c,
          503,
          "This feature is unavailable on Berryon Cloud",
          "CLOUD_FEATURE_UNAVAILABLE",
        );
      const privateAvatarRequestHash = createHash("sha256")
        .update(JSON.stringify(data, Object.keys(data).sort()))
        .digest("hex");
      try {
        const replay = await replayPrivateAvatarTask({
          userId: session.user.id,
          idempotencyKey,
          privateAvatarRequestHash,
          providerModel: data.model,
        });
        if (replay) return ok(c, { task: replay }, 201);
      } catch (error) {
        if (error instanceof GenerationTaskSubmissionError) {
          return err(c, error.status, error.message, error.code, undefined, error.details);
        }
        return errors.internal(c, "Failed to recover video generation");
      }

      const aiService = c.var.aiService;
      if (!isSelfHostMode() && !aiService.isConfigured()) {
        return errors.serviceUnavailable(c, "AI video generation is not configured");
      }

      const uploadUrlError = await validateMarketingToolUrls({
        r2Service: c.var.r2Service,
        urls: data.referenceImages,
        userId: session.user.id,
      });
      if (uploadUrlError) return errors.badRequest(c, uploadUrlError);

      const rateLimitError = checkAIRateLimit(c, session.user.id);
      if (rateLimitError) return rateLimitError;

      if (!isSelfHostMode()) {
        await refreshPricingTariffsIfStale();
        const quote = quoteVideoMicroUsd({
          modelId: data.model,
          duration: data.duration,
          resolution: data.resolution,
          referenceImageCount: countVideoReferenceImages(data),
        });
        if (quote.microUsd > 0 && approvedMicroUsd === undefined) {
          return err(
            c,
            409,
            "Refresh the page to review the current price before submitting.",
            "QUOTE_CHANGED",
            undefined,
            {
              microUsd: quote.microUsd,
            },
          );
        }
        if (approvedMicroUsd !== undefined && quote.microUsd > approvedMicroUsd) {
          return err(c, 409, "Price changed. Please confirm again.", "QUOTE_CHANGED", undefined, {
            microUsd: quote.microUsd,
          });
        }
        const balanceMicroUsd = await getBalanceMicroUsd(session.user.id);
        if (balanceMicroUsd < quote.microUsd) {
          return err(
            c,
            402,
            "Insufficient balance to generate video",
            ERROR_CODES.INSUFFICIENT_BALANCE,
            undefined,
            { requiredMicroUsd: quote.microUsd, balanceMicroUsd },
          );
        }
      }

      if (!isApimartPrivateAvatarConfigured()) {
        return errors.serviceUnavailable(c, "Private-avatar review is not configured");
      }

      // The review runs synchronously so the client never polls a separate review task.
      let review: Awaited<ReturnType<typeof reviewPrivateAvatar>>;
      try {
        review = await reviewPrivateAvatar({
          imageUrls: data.referenceImages,
          userId: session.user.id,
        });
      } catch (error) {
        // Provider bodies can echo submitted content; log only the failure shape.
        console.warn("[Private avatar] review provider error", {
          errorName: error instanceof Error ? error.name : "unknown",
          userId: session.user.id,
        });
        return err(c, 502, PRIVATE_AVATAR_PROVIDER_ERROR_MESSAGE, "PRIVATE_AVATAR_PROVIDER_ERROR");
      }

      if (review.kind === "refused") {
        return err(c, 422, PRIVATE_AVATAR_REFUSED_MESSAGE, "PRIVATE_AVATAR_REVIEW_REFUSED");
      }
      if (review.kind === "timeout") {
        return err(c, 503, PRIVATE_AVATAR_TIMEOUT_MESSAGE, "PRIVATE_AVATAR_REVIEW_TIMEOUT");
      }

      try {
        const task = await submitGenerationTask(
          {
            type: "video_generate",
            userId: session.user.id,
            projectId: null,
            aiService,
            source: "marketing_tool",
            metadata: { marketingTool: { toolSlug: data.toolSlug } },
            request: {
              aspectRatio: data.aspectRatio,
              duration: data.duration,
              generateAudio: data.generateAudio,
              model: data.model,
              prompt: data.prompt,
              referenceAssets: review.assetUrls,
              resolution: data.resolution,
              videoInputMode: "reference",
            },
          },
          {
            idempotencyKey,
            privateAvatarRequestHash,
            approvedMicroUsd,
            approvalIsCap: true,
          },
        );
        return ok(c, { task }, 201);
      } catch (error) {
        if (error instanceof GenerationTaskSubmissionError) {
          return err(c, error.status, error.message, error.code, undefined, error.details);
        }
        return errors.internal(c, "Failed to submit video generation");
      }
    },
  );
