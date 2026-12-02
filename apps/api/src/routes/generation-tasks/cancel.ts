import { zValidator } from "@hono/zod-validator";
import { cancelGenerationTasksSchema } from "@repo/shared";
import { Hono } from "hono";
import { cancelGenerationTasks } from "../../lib/generation-task-service";
import { getSessionOrMock } from "../../lib/mock-session";
import { errors, ok } from "../../lib/response";
import { withTaskCreditReceipts } from "../../lib/task-credit-receipt";

const cancelRoute = new Hono().post(
  "/",
  zValidator("json", cancelGenerationTasksSchema),
  async (c) => {
    const session = await getSessionOrMock(c);
    if (!session) {
      return errors.unauthorized(c);
    }

    const { taskIds } = c.req.valid("json");
    const tasks = await cancelGenerationTasks({
      userId: session.user.id,
      taskIds,
    });

    return ok(c, { tasks: await withTaskCreditReceipts(session.user.id, tasks) });
  },
);

export default cancelRoute;
