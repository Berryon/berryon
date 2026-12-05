import { zValidator } from "@hono/zod-validator";
import { flowAgentPlanRequestSchema, flowTextGenerateRequestSchema } from "@repo/shared";
import { Hono } from "hono";
import { getByokOverridesForUser } from "../../lib/byok-store";
import { getSessionOrMock } from "../../lib/mock-session";
import { errors, ok } from "../../lib/response";
import { verifyProjectAccess } from "../ai-images/helpers";
import {
  createDefaultFlowAiExecutor,
  type FlowAiExecutor,
  type FlowLlmCredentials,
} from "./flow-ai-llm";

export interface FlowAiRouteOptions {
  executor?: FlowAiExecutor;
  resolveCredentials?: (userId: string) => Promise<FlowLlmCredentials | undefined>;
  verifyAccess?: (
    c: Parameters<typeof verifyProjectAccess>[0],
    projectId: string,
    userId: string,
  ) => Promise<{ error: Response | null }>;
  getSession?: typeof getSessionOrMock;
}

export function createFlowAiRoute(options: FlowAiRouteOptions = {}) {
  const executor = options.executor ?? createDefaultFlowAiExecutor();
  const verifyAccess = options.verifyAccess ?? verifyProjectAccess;
  const getSession = options.getSession ?? getSessionOrMock;

  return new Hono()
    .post("/text", zValidator("json", flowTextGenerateRequestSchema), async (c) => {
      const session = await getSession(c);
      if (!session) return errors.unauthorized(c);

      const body = c.req.valid("json");
      const { error } = await verifyAccess(c, body.projectId, session.user.id);
      if (error) return error;

      try {
        const credentials = options.resolveCredentials
          ? await options.resolveCredentials(session.user.id)
          : undefined;
        const result = await executor.generateText(body, credentials);
        return ok(c, result);
      } catch (err) {
        const message = err instanceof Error ? err.message : "Flow text generation failed";
        if (message.includes("No LLM provider key is configured")) {
          return errors.serviceUnavailable(c, message);
        }
        return errors.internal(c, message);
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
      } catch (err) {
        const message = err instanceof Error ? err.message : "Flow agent planning failed";
        if (message.includes("No LLM provider key is configured")) {
          return errors.serviceUnavailable(c, message);
        }
        return errors.internal(c, message);
      }
    });
}

const flowAiRoute = createFlowAiRoute({
  resolveCredentials: getByokOverridesForUser,
});
export default flowAiRoute;
