import { isIP } from "node:net";
import { zValidator } from "@hono/zod-validator";
import {
  type SecurityEventListInput,
  type SecurityEventListResponse,
  securityEventListInputSchema,
} from "@repo/shared";
import { and, count, desc, eq, gte, ilike, inArray, lte, ne, or, sql } from "drizzle-orm";
import { Hono } from "hono";
import { db } from "../db";
import { securityEvents as events, generationTasks, rewardEvents, user } from "../db/schema";
import { ok } from "../lib/response";
import { hashRewardIdentifier } from "../lib/reward-event-service";
import { requireAdmin } from "../middleware/admin";

export async function listSecurityEvents(
  input: SecurityEventListInput,
): Promise<SecurityEventListResponse> {
  const from = new Date(
    Math.max(Date.now() - 30 * 86400000, input.from ? Date.parse(input.from) : 0),
  );
  const to = input.to ? new Date(input.to) : new Date();
  const search = input.search;
  const ipHash = isIP(search) ? hashRewardIdentifier(search) : search;
  // Exact identifiers/IPs, partial email. Escape LIKE wildcards supplied by the user.
  const emailPattern = `%${search.replace(/[\\%_]/g, "\\$&")}%`;
  const conditions = and(
    ne(events.event, "agent_chat_admission"),
    gte(events.createdAt, from),
    lte(events.createdAt, to),
    input.outcome ? eq(events.outcome, input.outcome) : undefined,
    search
      ? or(
          ilike(user.email, emailPattern),
          eq(events.userId, search),
          eq(events.actorUserId, search),
          eq(events.ip, search),
          eq(events.ipHash, ipHash),
          eq(events.deviceHash, search),
          eq(events.sessionHash, search),
          eq(events.requestId, search),
          sql`${events.taskId}::text = ${search}`,
        )
      : undefined,
  );
  const [rows, [total]] = await Promise.all([
    db
      .select({
        event: events,
        email: user.email,
        taskStatus: generationTasks.status,
        finishedAt: generationTasks.finishedAt,
      })
      .from(events)
      .leftJoin(user, eq(events.userId, user.id))
      .leftJoin(generationTasks, eq(events.taskId, generationTasks.id))
      .where(conditions)
      .orderBy(desc(events.createdAt), desc(events.id))
      .limit(input.limit)
      .offset((input.page - 1) * input.limit),
    db
      .select({ value: count() })
      .from(events)
      .leftJoin(user, eq(events.userId, user.id))
      .where(conditions),
  ]);
  // Reuse reward evidence, including other accounts using an IP or device hash found on this page.
  const hashes = [...new Set(rows.flatMap((r) => (r.event.ipHash ? [r.event.ipHash] : [])))];
  const deviceHashes = [
    ...new Set(rows.flatMap((r) => (r.event.deviceHash ? [r.event.deviceHash] : []))),
  ];
  const rewards = search
    ? await db
        .select({
          id: rewardEvents.id,
          createdAt: rewardEvents.createdAt,
          email: user.email,
          userId: rewardEvents.userId,
          ipHash: rewardEvents.ipHash,
          deviceHash: rewardEvents.deviceHash,
          status: rewardEvents.status,
          reason: rewardEvents.reason,
          amount: rewardEvents.amount,
          type: rewardEvents.type,
        })
        .from(rewardEvents)
        .leftJoin(user, eq(rewardEvents.userId, user.id))
        .where(
          and(
            gte(rewardEvents.createdAt, from),
            lte(rewardEvents.createdAt, to),
            or(
              ilike(user.email, emailPattern),
              eq(rewardEvents.userId, search),
              eq(rewardEvents.ipHash, ipHash),
              eq(rewardEvents.deviceHash, search),
              hashes.length ? inArray(rewardEvents.ipHash, hashes) : undefined,
              deviceHashes.length ? inArray(rewardEvents.deviceHash, deviceHashes) : undefined,
            ),
          ),
        )
        .orderBy(desc(rewardEvents.createdAt))
        .limit(101)
    : [];
  return {
    events: rows.map(({ event, email, taskStatus, finishedAt }) => ({
      ...event,
      email,
      createdAt: event.createdAt.toISOString(),
      clearanceExpiresAt: event.clearanceExpiresAt?.toISOString() ?? null,
      taskStatus,
      finishedAt: finishedAt?.toISOString() ?? null,
    })),
    pagination: { page: input.page, limit: input.limit, total: total.value },
    rewards: rewards.slice(0, 100).map((r) => ({ ...r, createdAt: r.createdAt.toISOString() })),
    rewardsTruncated: rewards.length > 100,
  };
}

export default new Hono().post(
  "/list",
  requireAdmin,
  zValidator("json", securityEventListInputSchema),
  async (c) => ok(c, await listSecurityEvents(c.req.valid("json"))),
);
