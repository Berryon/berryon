import { zValidator } from "@hono/zod-validator";
import { paginationSchema, updateUserSchema } from "@repo/shared";
import { count, desc, eq } from "drizzle-orm";
import { Hono } from "hono";
import { db } from "../db";
import { creditRecords, user } from "../db/schema";
import { getSessionOrMock } from "../lib/mock-session";
import { errors, ok } from "../lib/response";

const userRoute = new Hono()
  /**
   * GET /user/me
   * Get current user's profile including credits
   */
  .get("/me", async (c) => {
    const session = await getSessionOrMock(c);
    if (!session) {
      return errors.unauthorized(c);
    }

    const userData = await db.query.user.findFirst({
      where: eq(user.id, session.user.id),
      columns: {
        id: true,
        name: true,
        email: true,
        credits: true,
      },
    });

    if (!userData) {
      return errors.notFound(c, "User not found");
    }

    return ok(c, userData);
  })

  /**
   * PATCH /user/me
   * Update current user's profile
   */
  .patch("/me", zValidator("json", updateUserSchema), async (c) => {
    const session = await getSessionOrMock(c);
    if (!session) {
      return errors.unauthorized(c);
    }

    const { name } = c.req.valid("json");

    const [updatedUser] = await db
      .update(user)
      .set({ name, updatedAt: new Date() })
      .where(eq(user.id, session.user.id))
      .returning({
        id: user.id,
        name: user.name,
        email: user.email,
        credits: user.credits,
      });

    if (!updatedUser) {
      return errors.notFound(c, "User not found");
    }

    return ok(c, updatedUser);
  })

  /**
   * GET /user/credits/history
   * Get paginated credit change history for current user
   */
  .get("/credits/history", zValidator("query", paginationSchema), async (c) => {
    const session = await getSessionOrMock(c);
    if (!session) {
      return errors.unauthorized(c);
    }

    const { page, limit } = c.req.valid("query");
    const offset = (page - 1) * limit;

    const [records, countResult] = await Promise.all([
      db.query.creditRecords.findMany({
        where: eq(creditRecords.userId, session.user.id),
        orderBy: [desc(creditRecords.createdAt)],
        limit,
        offset,
      }),
      db
        .select({ total: count() })
        .from(creditRecords)
        .where(eq(creditRecords.userId, session.user.id)),
    ]);

    return ok(c, {
      records,
      pagination: {
        page,
        limit,
        total: countResult[0]?.total ?? 0,
      },
    });
  });

export default userRoute;
