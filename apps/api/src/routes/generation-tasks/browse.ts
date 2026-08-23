import { zValidator } from "@hono/zod-validator";
import { browseGenerationTasksSchema } from "@repo/shared";
import { Hono } from "hono";
import { browseGenerationTasks } from "../../lib/generation-task-service";
import { getSessionOrMock } from "../../lib/mock-session";
import { errors, ok } from "../../lib/response";

const browseRoute = new Hono().post(
  "/",
  zValidator("json", browseGenerationTasksSchema),
  async (c) => {
    const session = await getSessionOrMock(c);
    if (!session) {
      return errors.unauthorized(c);
    }

    const { projectId, size, cursor, orderBy, directGenerationsOnly } = c.req.valid("json");
    const result = await browseGenerationTasks({
      userId: session.user.id,
      projectId,
      size,
      cursor,
      orderBy,
      directGenerationsOnly,
    });

    return ok(c, result);
  },
);

export default browseRoute;
