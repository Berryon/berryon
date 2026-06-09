import { Hono } from "hono";
import { getSessionOrMock } from "../../lib/mock-session";
import { errors, ok } from "../../lib/response";
import { getWorkspaceStorageUsage } from "../../lib/storage-service";

export const usageRoute = new Hono().post("/", async (c) => {
  const session = await getSessionOrMock(c);
  if (!session) return errors.unauthorized(c);

  const usage = await getWorkspaceStorageUsage(session.user.id);
  return ok(c, usage);
});
