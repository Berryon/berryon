import { zValidator } from "@hono/zod-validator";
import { uploadTransferSchema } from "@repo/shared";
import { Hono } from "hono";
import { bodyLimit } from "hono/body-limit";
import { db } from "../db";
import { uploadTransfers } from "../db/schema";
import { getSessionOrMock } from "../lib/mock-session";
import { checkRateLimit } from "../lib/rate-limit";
import { errors } from "../lib/response";
import { getUploadRelay, uploadAudience } from "../lib/upload-relay";

export default new Hono().post(
  "/",
  bodyLimit({ maxSize: 1024 }),
  zValidator("json", uploadTransferSchema),
  async (c) => {
    const session = await getSessionOrMock(c);
    if (!session) return errors.unauthorized(c);
    if (!getUploadRelay()) return c.body(null, 204);
    if (
      checkRateLimit(`upload-transfer:${session.user.id}`, { windowMs: 60_000, maxRequests: 80 })
        .limited
    )
      return errors.tooManyRequests(c);
    await db.insert(uploadTransfers).values({
      ...c.req.valid("json"),
      ...uploadAudience(c.req.raw.headers),
    });
    return c.body(null, 204);
  },
);
