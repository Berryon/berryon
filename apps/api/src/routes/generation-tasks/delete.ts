import { zValidator } from "@hono/zod-validator";
import { deleteGenerationTasksSchema } from "@repo/shared";
import { Hono } from "hono";
import { deleteGenerationTasks } from "../../lib/generation-task-service";
import { getSessionOrMock } from "../../lib/mock-session";
import { errors, ok } from "../../lib/response";

const deleteRoute = new Hono().post(
  "/",
  zValidator("json", deleteGenerationTasksSchema),
  async (c) => {
    const session = await getSessionOrMock(c);
    if (!session) {
      return errors.unauthorized(c);
    }

    const { taskIds } = c.req.valid("json");
    const deletedTaskIds = await deleteGenerationTasks({
      userId: session.user.id,
      taskIds,
    });

    return ok(c, { taskIds: deletedTaskIds });
  },
);

export default deleteRoute;
