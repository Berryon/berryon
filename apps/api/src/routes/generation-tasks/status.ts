import { zValidator } from "@hono/zod-validator";
import { statusGenerationTasksSchema } from "@repo/shared";
import { Hono } from "hono";
import { getGenerationTaskStatusUpdates } from "../../lib/generation-task-status-service";
import { getSessionOrMock } from "../../lib/mock-session";
import { errors, ok } from "../../lib/response";

const statusRoute = new Hono().post(
  "/",
  zValidator("json", statusGenerationTasksSchema),
  async (c) => {
    const session = await getSessionOrMock(c);
    if (!session) {
      return errors.unauthorized(c);
    }

    const { taskIds } = c.req.valid("json");
    const tasks = await getGenerationTaskStatusUpdates({
      userId: session.user.id,
      taskIds,
    });

    return ok(c, { tasks });
  },
);

export default statusRoute;
