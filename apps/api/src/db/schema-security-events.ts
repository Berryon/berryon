import { sql } from "drizzle-orm";
import { boolean, index, integer, pgTable, text, timestamp, uuid } from "drizzle-orm/pg-core";

// No auth/session foreign key: an expired session must not erase investigation evidence.
export const securityEvents = pgTable(
  "security_events",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    event: text("event").notNull(),
    requestId: text("request_id"),
    userId: text("user_id"),
    actorUserId: text("actor_user_id"),
    sessionHash: text("session_hash"),
    deviceHash: text("device_hash"),
    taskId: uuid("task_id"),
    path: text("path"),
    ip: text("ip"),
    ipHash: text("ip_hash"),
    ipTrusted: boolean("ip_trusted").notNull().default(false),
    country: text("country"),
    asn: integer("asn"),
    hostingOrVpnAsn: boolean("hosting_or_vpn_asn"),
    userAgent: text("user_agent"),
    source: text("source"),
    model: text("model"),
    outcome: text("outcome").notNull(),
    reason: text("reason"),
    policyVersion: text("policy_version"),
    verification: text("verification"),
    clearanceExpiresAt: timestamp("clearance_expires_at", { withTimezone: true }),
    httpStatus: integer("http_status"),
  },
  (table) => [
    index("security_events_created_idx").on(table.createdAt),
    index("security_events_user_created_idx").on(table.userId, table.createdAt),
    index("security_events_ip_hash_created_idx").on(table.ipHash, table.createdAt),
    index("security_events_session_created_idx").on(table.sessionHash, table.createdAt),
    index("security_events_device_created_idx")
      .on(table.deviceHash, table.createdAt)
      .where(sql`${table.deviceHash} IS NOT NULL`),
    index("security_events_task_idx").on(table.taskId),
    index("security_events_request_idx").on(table.requestId),
  ],
);
