import { zValidator } from "@hono/zod-validator";
import { browseGenerationTasksSchema } from "@repo/shared";
import { Hono } from "hono";
import { browseGenerationTasks } from "../../lib/generation-task-service";
import { getSessionOrMock } from "../../lib/mock-session";
import { errors, ok } from "../../lib/response";
import { withTaskCreditReceipts } from "../../lib/task-credit-receipt";
import { verifyProjectAccess } from "../ai-images/helpers";

const browseRoute = new Hono().post(
  "/",
  zValidator("json", browseGenerationTasksSchema),
  async (c) => {
    const session = await getSessionOrMock(c);
    if (!session) {
      return errors.unauthorized(c);
    }

    const input = c.req.valid("json");
    if (input.unappliedAgentDecompositions) {
      const { error } = await verifyProjectAccess(c, input.projectId, session.user.id);
      if (error) return error;
    }
    const result = await browseGenerationTasks({
      userId: session.user.id,
      ...input,
    });

    return ok(c, { ...result, tasks: await withTaskCreditReceipts(session.user.id, result.tasks) });
  },
);

export default browseRoute;
