/**
 * Admin Routes
 * Protected by requireAdmin middleware — only users whose email
 * is listed in ADMIN_EMAILS env var can access these endpoints.
 */

import { zValidator } from "@hono/zod-validator";
import { count, desc, eq, ilike, or } from "drizzle-orm";
import { Hono } from "hono";
import { z } from "zod";
import { db } from "../db";
import { feedback, user } from "../db/schema";
import { addCredits } from "../lib/credits-service";
import {
  generateInviteCodes,
  getInviteCodeStats,
  listInviteCodes,
} from "../lib/invite-code-service";
import { getSessionOrMock } from "../lib/mock-session";
import { errors, ok } from "../lib/response";
import { isAdminEmail, requireAdmin } from "../middleware/admin";

// ── Exported service functions (for testing) ────────────────────────────

/**
 * List users with optional search query.
 */
export async function getUsers(
  page: number,
  limit: number,
  search?: string,
): Promise<{
  users: {
    id: string;
    name: string;
    email: string;
    credits: number;
    createdAt: Date;
  }[];
  total: number;
}> {
  const offset = (page - 1) * limit;

  const where = search
    ? or(ilike(user.name, `%${search}%`), ilike(user.email, `%${search}%`))
    : undefined;

  const [users, [{ value: total }]] = await Promise.all([
    db
      .select({
        id: user.id,
        name: user.name,
        email: user.email,
        credits: user.credits,
        createdAt: user.createdAt,
      })
      .from(user)
      .where(where)
      .orderBy(desc(user.createdAt))
      .limit(limit)
      .offset(offset),
    db.select({ value: count() }).from(user).where(where),
  ]);

  return { users, total };
}

/**
 * Grant credits to a user (admin action).
 */
export async function grantCredits(userId: string, amount: number, reason: string): Promise<void> {
  // Verify user exists
  const [existing] = await db.select({ id: user.id }).from(user).where(eq(user.id, userId));

  if (!existing) {
    throw new Error("User not found");
  }

  await addCredits(userId, amount, "admin_grant", { reason });
}

/**
 * Get all feedback (admin view) with optional status filter.
 */
export async function getAllFeedback(
  page: number,
  limit: number,
  status?: string,
): Promise<{
  records: {
    id: string;
    userId: string;
    type: string;
    message: string;
    status: string;
    adminNotes: string | null;
    createdAt: Date;
  }[];
  total: number;
}> {
  const offset = (page - 1) * limit;

  const where = status ? eq(feedback.status, status) : undefined;

  const [records, [{ value: total }]] = await Promise.all([
    db
      .select({
        id: feedback.id,
        userId: feedback.userId,
        type: feedback.type,
        message: feedback.message,
        status: feedback.status,
        adminNotes: feedback.adminNotes,
        createdAt: feedback.createdAt,
      })
      .from(feedback)
      .where(where)
      .orderBy(desc(feedback.createdAt))
      .limit(limit)
      .offset(offset),
    db.select({ value: count() }).from(feedback).where(where),
  ]);

  return { records, total };
}

/**
 * Update feedback status and admin notes.
 */
export async function updateFeedbackStatus(
  feedbackId: string,
  status: string,
  adminNotes?: string,
): Promise<{ id: string; status: string; adminNotes: string | null }> {
  const [updated] = await db
    .update(feedback)
    .set({
      status,
      adminNotes: adminNotes ?? null,
      updatedAt: new Date(),
    })
    .where(eq(feedback.id, feedbackId))
    .returning({
      id: feedback.id,
      status: feedback.status,
      adminNotes: feedback.adminNotes,
    });

  if (!updated) {
    throw new Error("Feedback not found");
  }

  return updated;
}

// ── Routes ──────────────────────────────────────────────────────────────

const adminRoute = new Hono()
  /**
   * GET /admin/check
   * Check if current user has admin access (no middleware guard)
   */
  .get("/check", async (c) => {
    const session = await getSessionOrMock(c);
    if (!session) {
      return errors.unauthorized(c);
    }
    return ok(c, { isAdmin: isAdminEmail(session.user.email) });
  })

  /**
   * GET /admin/users
   * List all users with optional search
   */
  .get("/users", requireAdmin, async (c) => {
    const page = Number(c.req.query("page") || "1");
    const limit = Number(c.req.query("limit") || "20");
    const search = c.req.query("search") || undefined;

    const result = await getUsers(page, limit, search);

    return ok(c, {
      users: result.users,
      pagination: { page, limit, total: result.total },
    });
  })

  /**
   * POST /admin/credits/grant
   * Grant credits to a user
   */
  .post(
    "/credits/grant",
    requireAdmin,
    zValidator(
      "json",
      z.object({
        userId: z.string().min(1),
        amount: z.number().int().positive(),
        reason: z.string().default("Admin grant"),
      }),
    ),
    async (c) => {
      const { userId, amount, reason } = c.req.valid("json");

      try {
        await grantCredits(userId, amount, reason);
        return ok(c, { granted: true });
      } catch (error) {
        if (error instanceof Error && error.message === "User not found") {
          return errors.notFound(c, "User not found");
        }
        throw error;
      }
    },
  )

  /**
   * GET /admin/feedback
   * List all feedback with optional status filter
   */
  .get("/feedback", requireAdmin, async (c) => {
    const page = Number(c.req.query("page") || "1");
    const limit = Number(c.req.query("limit") || "20");
    const status = c.req.query("status") || undefined;

    const result = await getAllFeedback(page, limit, status);

    return ok(c, {
      records: result.records,
      pagination: { page, limit, total: result.total },
    });
  })

  /**
   * PATCH /admin/feedback/:id
   * Update feedback status and admin notes
   */
  .patch(
    "/feedback/:id",
    requireAdmin,
    zValidator(
      "json",
      z.object({
        status: z.string().min(1),
        adminNotes: z.string().optional(),
      }),
    ),
    async (c) => {
      const id = c.req.param("id");
      const { status, adminNotes } = c.req.valid("json");

      try {
        const updated = await updateFeedbackStatus(id, status, adminNotes);
        return ok(c, updated);
      } catch (error) {
        if (error instanceof Error && error.message === "Feedback not found") {
          return errors.notFound(c, "Feedback not found");
        }
        throw error;
      }
    },
  )

  /**
   * POST /admin/invite-codes/generate
   * Generate invite codes in bulk
   */
  .post(
    "/invite-codes/generate",
    requireAdmin,
    zValidator(
      "json",
      z.object({
        count: z.number().int().min(1).max(100),
        maxUses: z.number().int().positive().optional(),
        expiresAt: z.string().datetime().optional(),
      }),
    ),
    async (c) => {
      const session = await getSessionOrMock(c);
      if (!session) return errors.unauthorized(c);

      const { count, maxUses, expiresAt } = c.req.valid("json");
      const codes = await generateInviteCodes(session.user.id, count, {
        maxUses,
        expiresAt: expiresAt ? new Date(expiresAt) : undefined,
      });

      return ok(c, { codes });
    },
  )

  /**
   * GET /admin/invite-codes
   * List all invite codes with usage stats
   */
  .get("/invite-codes", requireAdmin, async (c) => {
    const page = Number(c.req.query("page") || "1");
    const limit = Number(c.req.query("limit") || "20");

    const [list, stats] = await Promise.all([
      listInviteCodes(page, limit),
      getInviteCodeStats(),
    ]);

    return ok(c, {
      codes: list.codes,
      pagination: { page, limit, total: list.total },
      stats,
    });
  });

export default adminRoute;
