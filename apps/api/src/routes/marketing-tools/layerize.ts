import { zValidator } from "@hono/zod-validator";
import { decomposeProcessingModeSchema } from "@repo/shared";
import { Hono } from "hono";
import { z } from "zod";
import {
  GenerationTaskSubmissionError,
  submitGenerationTask,
} from "../../lib/generation-task-service";
import { getLayerizeBillingOfferStatus } from "../../lib/layerize-billing";
import { getSessionOrMock } from "../../lib/mock-session";
import { err, errors, ok } from "../../lib/response";
import "../../services/types";
import { checkAIRateLimit } from "../ai-images/helpers";
import { validateMarketingToolImageUrl } from "./upload";

const layerizeMarketingToolSchema = z.object({
  toolSlug: z.enum(["image-layer-separator", "seedream-5-pro-layerize"]),
  imageUrl: z
    .string()
    .url("Image must be uploaded before layer separation")
    .refine((value) => !value.trim().toLowerCase().startsWith("data:"), {
      message: "Image must be uploaded before layer separation",
    }),
  mode: decomposeProcessingModeSchema.default("fast"),
});

const layerizeMarketingToolRoute = new Hono()
  .get("/offer", async (c) => {
    const session = await getSessionOrMock(c);
    if (!session) return errors.unauthorized(c);

    return ok(c, await getLayerizeBillingOfferStatus(session.user.id));
  })
  .post("/", zValidator("json", layerizeMarketingToolSchema), async (c) => {
    const session = await getSessionOrMock(c);
    if (!session) return errors.unauthorized(c);

    const aiService = c.var.aiService;
    if (!aiService.isConfigured()) {
      return errors.serviceUnavailable(c, "AI image layer separation is not configured");
    }

    const data = c.req.valid("json");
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
            mode: data.mode,
          },
        },
        { idempotencyKey: c.req.header("idempotency-key") },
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
  });

export default layerizeMarketingToolRoute;
