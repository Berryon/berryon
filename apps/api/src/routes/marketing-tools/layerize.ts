import { zValidator } from "@hono/zod-validator";
import { marketingLayerizeRequestSchema } from "@repo/shared";
import { Hono } from "hono";
import {
  GenerationTaskSubmissionError,
  submitGenerationTask,
} from "../../lib/generation-task-service";
import { getSessionOrMock } from "../../lib/mock-session";
import { err, errors, ok } from "../../lib/response";
import { isSelfHostMode } from "../../lib/self-host-mode";
import "../../services/types";
import { checkAIRateLimit, generationApprovalSchema } from "../ai-images/helpers";
import { validateMarketingToolImageUrl } from "./upload";

function resolveLayerizeModel(toolSlug: string) {
  return toolSlug === "bria-ad-delayer" ? "bria-ad-delayer" : "seedream-5-pro";
}

const layerizeMarketingToolRoute = new Hono().post(
  "/",
  zValidator("json", marketingLayerizeRequestSchema.and(generationApprovalSchema)),
  async (c) => {
    const session = await getSessionOrMock(c);
    if (!session) return errors.unauthorized(c);

    const aiService = c.var.aiService;
    if (!isSelfHostMode() && !aiService.isConfigured()) {
      return errors.serviceUnavailable(c, "AI image layer separation is not configured");
    }

    const data = c.req.valid("json");
    const expectedModel = resolveLayerizeModel(data.toolSlug);
    const model = data.model ?? "seedream-5-pro";
    if (model !== expectedModel) {
      return errors.badRequest(c, "Layer separation model does not match the selected tool");
    }
    if (model === "seedream-5-pro" && data.textMode !== undefined) {
      return errors.badRequest(c, "textMode is supported only by Bria AD Delayer");
    }
    if (model === "bria-ad-delayer" && data.mode !== undefined) {
      return errors.badRequest(c, "mode is supported only by Seedream Layerize");
    }
    const imageUrlError = await validateMarketingToolImageUrl({
      r2Service: c.var.r2Service,
      url: data.imageUrl,
      userId: session.user.id,
    });
    if (imageUrlError) return errors.badRequest(c, imageUrlError);

    const rateLimitError = checkAIRateLimit(c, session.user.id);
    if (rateLimitError) return rateLimitError;

    try {
      const task = await submitGenerationTask(
        {
          type: "image_decompose",
          userId: session.user.id,
          projectId: null,
          aiService,
          source: "marketing_tool",
          metadata: {
            marketingTool: {
              toolSlug: "image-layer-separator",
            },
          },
          request: {
            imageUrl: data.imageUrl,
            model,
            ...(data.mode === undefined ? {} : { mode: data.mode }),
            ...(data.textMode === undefined ? {} : { textMode: data.textMode }),
          },
        },
        {
          idempotencyKey: c.req.header("idempotency-key"),
          approvedMicroUsd: data.approvedMicroUsd,
          approvalIsCap: true,
        },
      );

      return ok(c, { task }, 201);
    } catch (error) {
      if (error instanceof GenerationTaskSubmissionError) {
        return err(c, error.status, error.message, error.code, undefined, error.details);
      }
      const message =
        error instanceof Error ? error.message : "Failed to submit layer separation task";
      return errors.internal(c, message);
    }
  },
);

export default layerizeMarketingToolRoute;
