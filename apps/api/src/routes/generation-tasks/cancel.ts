import { zValidator } from "@hono/zod-validator";
import { cancelGenerationTasksSchema } from "@repo/shared";
import { Hono } from "hono";
import { cancelGenerationTasks } from "../../lib/generation-task-service";
import { getSessionOrMock } from "../../lib/mock-session";
import { publishRealtimeEvent } from "../../lib/realtime-bus";
import { errors, ok } from "../../lib/response";
import { withTaskChargeReceipts } from "../../lib/task-charge-receipt";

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

    for (const task of tasks) {
      if (task.projectId) {
        publishRealtimeEvent({
          kind: "generation_task",
          projectId: task.projectId,
          taskId: task.id,
          status: task.status,
        });
      }
      publishRealtimeEvent({
        kind: "generation_task_user",
        userId: session.user.id,
        taskId: task.id,
        status: task.status,
      });
    }

    return ok(c, { tasks: withTaskChargeReceipts(tasks) });
  },
);

export default cancelRoute;
