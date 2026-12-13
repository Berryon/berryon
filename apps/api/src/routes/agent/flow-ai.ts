import { zValidator } from "@hono/zod-validator";
import { flowAgentPlanRequestSchema, flowTextGenerateRequestSchema } from "@repo/shared";
import { type Context, Hono } from "hono";
import { getByokOverridesForUser } from "../../lib/byok-store";
import { GenerationTaskSubmissionError } from "../../lib/generation-task-service-helpers";
import { appLogger } from "../../lib/logger";
import { assertMediaResourceAccess } from "../../lib/media-resource-access";
import { getSessionOrMock } from "../../lib/mock-session";
import { err, errors, ok } from "../../lib/response";
import { verifyProjectAccess } from "../ai-images/helpers";
import {
  createDefaultFlowAiExecutor,
  type FlowAiExecutor,
  FlowLlmAuthError,
  type FlowLlmCredentials,
  FlowLlmInvalidBaseUrlError,
  FlowLlmNotConfiguredError,
} from "./flow-ai-llm";

export interface FlowAiRouteOptions {
  executor?: FlowAiExecutor;
  resolveCredentials?: (userId: string) => Promise<FlowLlmCredentials | undefined>;
  verifyMedia?: (userId: string, urls: readonly string[]) => Promise<void>;
  verifyAccess?: (
    c: Parameters<typeof verifyProjectAccess>[0],
    projectId: string,
    userId: string,
  ) => Promise<{ error: Response | null }>;
  getSession?: typeof getSessionOrMock;
}

function handleFlowAiError(
  c: Context,
  error: unknown,
  fallbackMessage: string,
  meta: { userId: string; projectId: string; endpoint: "text" | "plan" },
) {
  if (error instanceof FlowLlmNotConfiguredError) {
    return errors.serviceUnavailable(c, error.message);
  }
  if (error instanceof FlowLlmAuthError) {
    appLogger.warn(
      { err: error, userId: meta.userId, projectId: meta.projectId, endpoint: meta.endpoint },
      "Flow AI upstream authentication failed",
    );
    return err(
      c,
      422,
      "The configured LLM API key was rejected by the provider.",
      "BYOK_AUTH_FAILED",
    );
  }
  if (error instanceof FlowLlmInvalidBaseUrlError) {
    appLogger.warn(
      { err: error, userId: meta.userId, projectId: meta.projectId, endpoint: meta.endpoint },
      "Flow AI rejected invalid custom base URL",
    );
    return err(c, 422, "The configured custom LLM base URL is not allowed.", "INVALID_BASE_URL");
  }
  appLogger.warn(
    { err: error, userId: meta.userId, projectId: meta.projectId, endpoint: meta.endpoint },
    fallbackMessage,
  );
  return errors.internal(c, fallbackMessage);
}

export function createFlowAiRoute(options: FlowAiRouteOptions = {}) {
  const executor = options.executor ?? createDefaultFlowAiExecutor();
  const verifyAccess = options.verifyAccess ?? verifyProjectAccess;
  const verifyMedia = options.verifyMedia ?? assertMediaResourceAccess;
  const getSession = options.getSession ?? getSessionOrMock;

  return new Hono()
    .post("/text", zValidator("json", flowTextGenerateRequestSchema), async (c) => {
      const session = await getSession(c);
      if (!session) return errors.unauthorized(c);

      const body = c.req.valid("json");
      const { error } = await verifyAccess(c, body.projectId, session.user.id);
      if (error) return error;

      if (body.upstreamImages.length > 0) {
        try {
          await verifyMedia(session.user.id, body.upstreamImages);
        } catch (caught) {
          if (caught instanceof GenerationTaskSubmissionError) {
            return err(c, caught.status, caught.message, caught.code);
          }
          return errors.forbidden(c, "Media resource is not accessible");
        }
      }

      try {
        const credentials = options.resolveCredentials
          ? await options.resolveCredentials(session.user.id)
          : undefined;
        const result = await executor.generateText(body, credentials);
        return ok(c, result);
      } catch (caught) {
        return handleFlowAiError(c, caught, "Flow text generation failed", {
          userId: session.user.id,
          projectId: body.projectId,
          endpoint: "text",
        });
      }
    })
    .post("/plan", zValidator("json", flowAgentPlanRequestSchema), async (c) => {
      const session = await getSession(c);
      if (!session) return errors.unauthorized(c);

      const body = c.req.valid("json");
      const { error } = await verifyAccess(c, body.projectId, session.user.id);
      if (error) return error;

      try {
        const credentials = options.resolveCredentials
          ? await options.resolveCredentials(session.user.id)
          : undefined;
        const result = await executor.planGraph(body, credentials);
        return ok(c, result);
      } catch (caught) {
        return handleFlowAiError(c, caught, "Flow agent planning failed", {
          userId: session.user.id,
          projectId: body.projectId,
          endpoint: "plan",
        });
      }
    });
}

const flowAiRoute = createFlowAiRoute({
  resolveCredentials: getByokOverridesForUser,
});
export default flowAiRoute;
