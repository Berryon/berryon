import { zValidator } from "@hono/zod-validator";
import { createFeedbackSchema, type FeedbackType } from "@repo/shared";
import { count, desc, eq } from "drizzle-orm";
import { Hono } from "hono";
import { db } from "../db";
import { feedback } from "../db/schema";
import { getSessionOrMock } from "../lib/mock-session";
import { checkRateLimit } from "../lib/rate-limit";
import { errors, ok } from "../lib/response";

/**
 * Create a feedback record.
 */
export async function createFeedback(userId: string, type: FeedbackType, message: string) {
  const [record] = await db.insert(feedback).values({ userId, type, message }).returning();
  return record;
}

/**
 * Get paginated feedback for a user.
 */
export async function getFeedbackByUser(userId: string, page: number, limit: number) {
  const offset = (page - 1) * limit;

  const [records, [{ value: total }]] = await Promise.all([
    db
      .select()
      .from(feedback)
      .where(eq(feedback.userId, userId))
      .orderBy(desc(feedback.createdAt))
      .limit(limit)
      .offset(offset),
    db.select({ value: count() }).from(feedback).where(eq(feedback.userId, userId)),
  ]);

  return { records, total };
}

const FEEDBACK_RATE_LIMIT = {
  windowMs: 60 * 60 * 1000, // 1 hour
  maxRequests: 5,
};

const feedbackRoute = new Hono()
  /**
   * POST /feedback
   * Submit a new feedback item
   */
  .post("/", zValidator("json", createFeedbackSchema), async (c) => {
    const session = await getSessionOrMock(c);
    if (!session) {
      return errors.unauthorized(c);
    }

    const rateCheck = checkRateLimit(`feedback:${session.user.id}`, FEEDBACK_RATE_LIMIT);
    if (rateCheck.limited) {
      return errors.tooManyRequests(c, "Too many feedback submissions. Please try again later.");
    }

    const { type, message } = c.req.valid("json");

    const record = await createFeedback(session.user.id, type, message);

    return ok(c, record, 201);
  })

  /**
   * GET /feedback
   * Get current user's feedback history (also usable by admin in future)
   */
  .get("/", async (c) => {
    const session = await getSessionOrMock(c);
    if (!session) {
      return errors.unauthorized(c);
    }

    const page = Number(c.req.query("page") || "1");
    const limit = Number(c.req.query("limit") || "10");

    const result = await getFeedbackByUser(session.user.id, page, limit);

    return ok(c, {
      records: result.records,
      pagination: { page, limit, total: result.total },
    });
  });

export default feedbackRoute;
