import { zValidator } from "@hono/zod-validator";
import { ordersQuerySchema } from "@repo/shared";
import { and, count, eq } from "drizzle-orm";
import { Hono } from "hono";
import { db } from "../db";
import { orders } from "../db/schema";
import { getSessionOrMock } from "../lib/mock-session";
import { errors, ok } from "../lib/response";

const ordersRoute = new Hono()
  /**
   * GET /orders
   * Get current user's order history with pagination
   */
  .get("/", zValidator("query", ordersQuerySchema), async (c) => {
    // Authentication check
    const session = await getSessionOrMock(c);
    if (!session) {
      return errors.unauthorized(c);
    }

    const { page, limit } = c.req.valid("query");
    const offset = (page - 1) * limit;
    const completedUserOrders = and(
      eq(orders.userId, session.user.id),
      eq(orders.status, "completed"),
    );

    // Get total count for pagination
    const [{ total }] = await db.select({ total: count() }).from(orders).where(completedUserOrders);

    // Query user's orders with pagination
    const userOrders = await db.query.orders.findMany({
      where: completedUserOrders,
      orderBy: (orders, { desc }) => [desc(orders.createdAt)],
      limit,
      offset,
    });

    return ok(c, {
      orders: userOrders,
      pagination: {
        page,
        limit,
        total,
        totalPages: Math.ceil(total / limit),
      },
    });
  });

export default ordersRoute;
