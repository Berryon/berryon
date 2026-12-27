import { zValidator } from "@hono/zod-validator";
import { retryGenerationTasksSchema } from "@repo/shared";
import { Hono } from "hono";
import { isDesktopMode } from "../../lib/desktop-security";
import {
  GenerationTaskSubmissionError,
  retryGenerationTasks,
} from "../../lib/generation-task-service";
import { getSessionOrMock } from "../../lib/mock-session";
import { preloadPricingTariffsForCatalog } from "../../lib/pricing-catalog-preload";
import { publishRealtimeEvent } from "../../lib/realtime-bus";
import { err, errors, ok } from "../../lib/response";
import { withTaskChargeReceipts } from "../../lib/task-charge-receipt";

const retryRoute = new Hono().post(
  "/",
  preloadPricingTariffsForCatalog,
  zValidator("json", retryGenerationTasksSchema),
  async (c) => {
    const session = await getSessionOrMock(c);
    if (!session) {
      return errors.unauthorized(c);
    }

    const aiService = c.var.aiService;
    if (!isDesktopMode() && !aiService.isConfigured()) {
      return errors.serviceUnavailable(c, "AI generation is not configured");
    }

    const { requestId, taskIds } = c.req.valid("json");

    try {
      const tasks = await retryGenerationTasks({
        userId: session.user.id,
        taskIds,
        retryRequestId: requestId,
        aiService,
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

      return ok(c, { tasks: withTaskChargeReceipts(tasks) }, 201);
    } catch (error) {
      if (error instanceof GenerationTaskSubmissionError) {
        return err(c, error.status, error.message, error.code, undefined, error.details);
      }

      const message = error instanceof Error ? error.message : "Failed to retry generation tasks";
      return errors.internal(c, message);
    }
  },
);

export default retryRoute;
