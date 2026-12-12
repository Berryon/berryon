import { zValidator } from "@hono/zod-validator";
import {
  healthFlagSchema,
  healthIssueSchema,
  healthOverviewSchema,
  healthReviewSchema,
  healthUpdateSchema,
} from "@repo/shared";
import { type Context, Hono } from "hono";
import { getSessionOrMock } from "../lib/mock-session";
import { err, errors, ok } from "../lib/response";
import { requireAdmin } from "../middleware/admin";
import { healthIssue, healthOverview } from "./agent-health-read";
import { scanAgentHealth } from "./agent-health-scan";
import { flagHealthRun, reviewHealthRun, updateHealthIssue } from "./agent-health-write";

async function mutate(c: Context, write: (actorId: string) => ReturnType<typeof reviewHealthRun>) {
  const session = await getSessionOrMock(c);
  if (!session) return errors.unauthorized(c);
  const result = await write(session.user.id);
  if (result === "ok") return ok(c, { ok: true });
  return err(
    c,
    result === "HEALTH_CONFLICT" ? 409 : result === "HEALTH_NOT_FOUND" ? 404 : 400,
    "Agent health update rejected",
    result,
  );
}

export default new Hono()
  .post("/overview", requireAdmin, zValidator("json", healthOverviewSchema), async (c) => {
    await scanAgentHealth();
    return ok(c, await healthOverview(c.req.valid("json")));
  })
  .post("/issue", requireAdmin, zValidator("json", healthIssueSchema), async (c) => {
    const detail = await healthIssue(c.req.valid("json"));
    return detail ? ok(c, detail) : errors.notFound(c);
  })
  .post("/update", requireAdmin, zValidator("json", healthUpdateSchema), (c) =>
    mutate(c, (id) => updateHealthIssue(c.req.valid("json"), id)),
  )
  .post("/review", requireAdmin, zValidator("json", healthReviewSchema), (c) =>
    mutate(c, (id) => reviewHealthRun(c.req.valid("json"), id)),
  )
  .post("/flag", requireAdmin, zValidator("json", healthFlagSchema), (c) => {
    const { runId, signal } = c.req.valid("json");
    return mutate(c, (id) => flagHealthRun(runId, signal, id));
  });
