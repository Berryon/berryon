import { zValidator } from "@hono/zod-validator";
import { adminIpBlockInputSchema } from "@repo/shared";
import { eq } from "drizzle-orm";
import { Hono } from "hono";
import { db } from "../db";
import { blockedIps } from "../db/schema";
import { appLogger } from "../lib/logger";
import { getSessionOrMock } from "../lib/mock-session";
import { errors, ok } from "../lib/response";
import { requireAdmin } from "../middleware/admin";
import { updateBlockedIpCache } from "../middleware/ip-block";

const adminIpBlocksRoute = new Hono()
  .post("/block", requireAdmin, zValidator("json", adminIpBlockInputSchema), async (c) => {
    const session = await getSessionOrMock(c);
    if (!session) return errors.unauthorized(c);
    const { ipAddress } = c.req.valid("json");
    await db
      .insert(blockedIps)
      .values({ ipAddress, blockedBy: session.user.email })
      .onConflictDoNothing({ target: blockedIps.ipAddress });
    updateBlockedIpCache(ipAddress, true);
    appLogger.info({ actorUserId: session.user.id, ipAddress }, "admin blocked IP");
    return ok(c, { ipAddress, blocked: true });
  })
  .post("/unblock", requireAdmin, zValidator("json", adminIpBlockInputSchema), async (c) => {
    const session = await getSessionOrMock(c);
    if (!session) return errors.unauthorized(c);
    const { ipAddress } = c.req.valid("json");
    await db.delete(blockedIps).where(eq(blockedIps.ipAddress, ipAddress));
    updateBlockedIpCache(ipAddress, false);
    appLogger.info({ actorUserId: session.user.id, ipAddress }, "admin unblocked IP");
    return ok(c, { ipAddress, blocked: false });
  });

export default adminIpBlocksRoute;
