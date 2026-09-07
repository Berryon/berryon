import { zValidator } from "@hono/zod-validator";
import type { Context, Next } from "hono";
import { Hono } from "hono";
import { z } from "zod";
import { env } from "../../env";
import {
  DEFAULT_LAYER_AGENT_PROMPTS,
  LAYER_AGENT_MODELS,
  runLayerAgentLab,
} from "../../lib/apimart-layer-agent-lab";
import { getSessionOrMock } from "../../lib/mock-session";
import { errors, ok } from "../../lib/response";
import { requireAdmin } from "../../middleware/admin";

const strategySchema = z.enum(["separate-calls", "sprite-sheet"]);
const requestSchema = z.object({
  imageUrl: z.string().url(),
  model: z.enum(LAYER_AGENT_MODELS).default("gpt-5.6-luna"),
  strategy: strategySchema.default("separate-calls"),
  prompt: z.string().trim().min(20).max(8_000).optional(),
  quality: z.enum(["low", "medium", "high"]).default("low"),
});

export function createLayerAgentLabRoute(options: {
  requireDevEnvironment: (c: Context, next: Next) => Promise<Response | undefined>;
}) {
  return new Hono()
    .get("/config", options.requireDevEnvironment, requireAdmin, async (c) => {
      const session = await getSessionOrMock(c);
      if (!session) return errors.unauthorized(c);
      return ok(c, {
        configured: Boolean(env.APIMART_API_KEY),
        models: LAYER_AGENT_MODELS,
        defaultPrompts: DEFAULT_LAYER_AGENT_PROMPTS,
      });
    })
    .post(
      "/run",
      options.requireDevEnvironment,
      requireAdmin,
      zValidator("json", requestSchema),
      async (c) => {
        const session = await getSessionOrMock(c);
        if (!session) return errors.unauthorized(c);
        if (!env.APIMART_API_KEY) {
          return errors.serviceUnavailable(c, "APIMart is not configured");
        }

        const input = c.req.valid("json");
        try {
          return ok(
            c,
            await runLayerAgentLab({
              apiKey: env.APIMART_API_KEY,
              baseUrl: env.APIMART_BASE_URL,
              model: input.model,
              strategy: input.strategy,
              imageUrl: input.imageUrl,
              prompt: input.prompt ?? DEFAULT_LAYER_AGENT_PROMPTS[input.strategy],
              quality: input.quality,
            }),
          );
        } catch (error) {
          return errors.internal(
            c,
            error instanceof Error ? error.message : "Layer agent experiment failed",
          );
        }
      },
    );
}
