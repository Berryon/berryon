import { zValidator } from "@hono/zod-validator";
import {
  ERROR_CODES,
  FLOW_SHOTS_MICRO_USD,
  flowShotsRequestSchema,
  flowTextGenerateRequestSchema,
  LLM_KEY_REQUIRED_MESSAGE,
  quoteFlowTextMicroUsd,
} from "@repo/shared";
import { type Context, Hono } from "hono";
import {
  getBalanceMicroUsd,
  isInsufficientBalanceError,
  spendBalanceDirect,
} from "../../lib/balance-service";
import { getByokOverridesForUser } from "../../lib/byok-store";
import { desktopModelError } from "../../lib/desktop-cloud-client";
import { keyRequiredCode } from "../../lib/desktop-cloud-session";
import { GenerationTaskSubmissionError } from "../../lib/generation-task-service-helpers";
import { appLogger } from "../../lib/logger";
import { assertMediaResourceAccess } from "../../lib/media-resource-access";
import { getSessionOrMock } from "../../lib/mock-session";
import { checkRateLimit } from "../../lib/rate-limit";
import { err, errors, ok } from "../../lib/response";
import { isSelfHostMode } from "../../lib/self-host-mode";
import { verifyProjectAccess } from "../ai-images/helpers";
import {
  createDefaultFlowAiExecutor,
  type FlowAiExecutor,
  FlowLlmAuthError,
  type FlowLlmCredentials,
  FlowLlmInvalidBaseUrlError,
  FlowLlmNotConfiguredError,
} from "./flow-ai-llm";

const FLOW_AI_LIMIT = { windowMs: 60_000, maxRequests: 30 };

interface FlowAiUsage {
  userId: string;
  endpoint: "text" | "shots";
  projectId: string;
  imageCount?: number;
}

function chargeFlowAiUsage({
  userId,
  amountMicroUsd,
  ...metadata
}: FlowAiUsage & { amountMicroUsd: number }) {
  return spendBalanceDirect({ userId, amountMicroUsd, type: "flow_ai", metadata });
}

export interface FlowAiRouteOptions {
  isBalanceBlocked?: (userId: string, amountMicroUsd: number) => Promise<boolean>;
  chargeFlowAi?: (params: FlowAiUsage & { amountMicroUsd: number }) => Promise<unknown>;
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
  meta: { userId: string; projectId: string; endpoint: FlowAiUsage["endpoint"] },
) {
  const cloudFailure = desktopModelError(error);
  if (cloudFailure) return err(c, cloudFailure.status, cloudFailure.message, cloudFailure.code);
  if (error instanceof FlowLlmNotConfiguredError) {
    if (isSelfHostMode())
      return err(c, 422, LLM_KEY_REQUIRED_MESSAGE, keyRequiredCode(ERROR_CODES.LLM_KEY_REQUIRED));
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
  const isBalanceBlocked =
    options.isBalanceBlocked ??
    (async (userId: string, amount: number) => (await getBalanceMicroUsd(userId)) < amount);
  const chargeFlowAi = options.chargeFlowAi ?? chargeFlowAiUsage;

  async function run<T>(
    c: Context,
    usage: FlowAiUsage,
    amountMicroUsd: number,
    execute: (credentials?: FlowLlmCredentials) => Promise<T>,
    approvedMicroUsd?: number,
  ) {
    const limit = checkRateLimit(`flow-ai:${usage.userId}`, FLOW_AI_LIMIT);
    if (limit.limited) {
      c.header("Retry-After", String(Math.max(1, Math.ceil(limit.resetMs / 1000))));
      return errors.tooManyRequests(c, "Flow AI rate limit exceeded. Please try again later.");
    }
    try {
      const credentials = await options.resolveCredentials?.(usage.userId);
      const hasUserLlmByok = Boolean(
        credentials?.openaiApiKey?.trim() ||
          credentials?.anthropicApiKey?.trim() ||
          credentials?.deepseekApiKey?.trim(),
      );
      const billingApplies = !isSelfHostMode() && !hasUserLlmByok;
      if (!billingApplies) return ok(c, await execute(credentials));
      if (approvedMicroUsd !== undefined && amountMicroUsd > approvedMicroUsd) {
        return err(c, 409, "Flow text price changed", "QUOTE_CHANGED", undefined, {
          microUsd: amountMicroUsd,
        });
      }
      if (await isBalanceBlocked(usage.userId, amountMicroUsd)) {
        return err(c, 402, "Insufficient balance to run Flow AI", ERROR_CODES.INSUFFICIENT_BALANCE);
      }
      const result = await execute(credentials);
      await chargeFlowAi({ ...usage, amountMicroUsd });
      return ok(c, result);
    } catch (caught) {
      if (isInsufficientBalanceError(caught)) {
        return err(c, 402, "Insufficient balance to run Flow AI", ERROR_CODES.INSUFFICIENT_BALANCE);
      }
      return handleFlowAiError(c, caught, "Flow text generation failed", usage);
    }
  }

  return new Hono()
    .post("/shots", zValidator("json", flowShotsRequestSchema), async (c) => {
      const session = await getSession(c);
      if (!session) return errors.unauthorized(c);
      const { approvedMicroUsd, ...body } = c.req.valid("json");
      const { projectId } = body;
      const { error } = await verifyAccess(c, projectId, session.user.id);
      if (error) return error;
      return run(
        c,
        { userId: session.user.id, projectId, endpoint: "shots" },
        FLOW_SHOTS_MICRO_USD,
        (credentials) => executor.writeShots(body, credentials),
        approvedMicroUsd,
      );
    })
    .post("/text", zValidator("json", flowTextGenerateRequestSchema), async (c) => {
      const session = await getSession(c);
      if (!session) return errors.unauthorized(c);

      const { approvedMicroUsd, ...body } = c.req.valid("json");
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

      return run(
        c,
        {
          userId: session.user.id,
          projectId: body.projectId,
          endpoint: "text",
          imageCount: body.upstreamImages.length,
        },
        quoteFlowTextMicroUsd(body.upstreamImages.length),
        (credentials) => executor.generateText(body, credentials),
        approvedMicroUsd,
      );
    });
}

const flowAiRoute = createFlowAiRoute({
  resolveCredentials: getByokOverridesForUser,
});
export default flowAiRoute;
