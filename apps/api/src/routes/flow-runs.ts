import { zValidator } from "@hono/zod-validator";
import { approveFlowRunSchema } from "@repo/shared";
import { Hono } from "hono";
import { z } from "zod";
import { approveFlowRun, listFlowRuns, stopFlowRun } from "../lib/flow-runs";
import { GenerationTaskSubmissionError } from "../lib/generation-task-service";
import { getSessionOrMock } from "../lib/mock-session";
import { err, errors, ok } from "../lib/response";
import { checkAIRateLimit } from "./ai-images/helpers";

const scope = z.object({ projectId: z.uuid() });
export default new Hono()
  .onError((e, c) => {
    if (e instanceof GenerationTaskSubmissionError) return err(c, e.status, e.message, e.code);
    throw e;
  })
  .get("/:projectId", zValidator("param", scope), async (c) => {
    const session = await getSessionOrMock(c);
    if (!session) return errors.unauthorized(c);
    c.header("Cache-Control", "no-store");
    return ok(c, await listFlowRuns(session.user.id, c.req.valid("param").projectId));
  })
  .post("/", zValidator("json", approveFlowRunSchema), async (c) => {
    const session = await getSessionOrMock(c);
    if (!session) return errors.unauthorized(c);
    const limited = checkAIRateLimit(c, session.user.id);
    if (limited) return limited;
    const id = await approveFlowRun(session.user.id, c.req.valid("json"));
    return ok(c, { id }, 202);
  })
  .post("/:projectId/:id/stop", zValidator("param", scope.extend({ id: z.uuid() })), async (c) => {
    const session = await getSessionOrMock(c);
    if (!session) return errors.unauthorized(c);
    const { id, projectId } = c.req.valid("param");
    await stopFlowRun(session.user.id, projectId, id);
    return ok(c, { id });
  });
