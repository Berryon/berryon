import { sql } from "drizzle-orm";
import { db } from "../db";
import { securityEvents } from "../db/schema";
import { appLogger } from "./logger";
import { requestContext } from "./request-context";
import { hashRewardIdentifier } from "./reward-event-service";

type AuditEvent = Pick<typeof securityEvents.$inferInsert, "event" | "outcome"> &
  Partial<
    Pick<
      typeof securityEvents.$inferInsert,
      | "userId"
      | "actorUserId"
      | "taskId"
      | "source"
      | "model"
      | "reason"
      | "policyVersion"
      | "httpStatus"
    >
  >;

export async function recordSecurityEvent(event: AuditEvent): Promise<void> {
  const context = requestContext.getStore();
  const data: typeof securityEvents.$inferInsert = {
    ...event,
    userId: event.userId ?? context?.userId,
    requestId: context?.requestId,
    sessionHash: context?.sessionHash,
    deviceHash: context?.deviceHash ?? null,
    path: context?.path,
    ip: context?.ip,
    ipHash: context?.ip ? hashRewardIdentifier(context.ip) : null,
    ipTrusted: context?.ipTrusted ?? false,
    country: context?.country ?? null,
    asn: context?.asn ?? null,
    hostingOrVpnAsn: context?.hostingOrVpnAsn ?? null,
    userAgent: context?.userAgent,
    verification: context?.verification,
    clearanceExpiresAt: context?.clearanceExpiresAt ? new Date(context.clearanceExpiresAt) : null,
  };
  if (context && event.event.startsWith("generation_")) {
    context.generationEvents = (context.generationEvents ?? 0) + 1;
  }
  try {
    await db.insert(securityEvents).values(data);
  } catch {
    // ponytail: audit failure must not turn an already charged submission into a retry.
    // Keep sanitized evidence in platform logs and alert Sentry; no prompt or credentials.
    appLogger.error(
      {
        event: "security_audit_write_failed",
        requestId: data.requestId,
        userId: data.userId,
        taskId: data.taskId,
      },
      "security audit persistence failed",
    );
  }
  // Raw IP and UA remain admin-only in the database, not Sentry or general logs.
  const { ip: _ip, userAgent: _ua, ...logData } = data;
  appLogger.info({ ...logData, component: "security" }, "security event");
}

export async function cleanupSecurityEvents(): Promise<void> {
  // Bounded batches prevent retention cleanup from monopolizing the database.
  await db.execute(sql`DELETE FROM security_events WHERE id IN (
    SELECT id FROM security_events WHERE created_at < now() - interval '30 days'
    ORDER BY created_at LIMIT 10000
  )`);
}
