import { zValidator } from "@hono/zod-validator";
import { statusGenerationTasksSchema } from "@repo/shared";
import { Hono } from "hono";
import { getGenerationTaskStatuses } from "../../lib/generation-task-service";
import { getGenerationTaskStatusUpdates } from "../../lib/generation-task-status-service";
import { getSessionOrMock } from "../../lib/mock-session";
import { errors, ok } from "../../lib/response";
import { withTaskCreditReceipts } from "../../lib/task-credit-receipt";

const statusRoute = new Hono().post(
  "/",
  zValidator("json", statusGenerationTasksSchema),
  async (c) => {
    const session = await getSessionOrMock(c);
    if (!session) {
      return errors.unauthorized(c);
    }

    const { includePayload, taskIds } = c.req.valid("json");
    const tasks = includePayload
      ? await getGenerationTaskStatuses({
          userId: session.user.id,
          taskIds,
          includeQueueMetadata: false,
        })
      : await getGenerationTaskStatusUpdates({
          userId: session.user.id,
          taskIds,
        });

    return ok(c, { tasks: await withTaskCreditReceipts(session.user.id, tasks) });
  },
);

export default statusRoute;
