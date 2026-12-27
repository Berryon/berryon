import { sql } from "drizzle-orm";
import { index, integer, jsonb, pgTable, text, timestamp, uuid } from "drizzle-orm/pg-core";
import { user } from "./schema";

export const rewardEvents = pgTable(
  "reward_events",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: text("user_id").references(() => user.id, { onDelete: "cascade" }),
    emailHash: text("email_hash"),
    type: text("type").notNull(),
    // Legacy credit amount. Grants since the USD switch write 0 here and record
    // metadata.amountMicroUsd instead.
    amount: integer("amount").notNull().default(0),
    status: text("status").notNull(),
    reason: text("reason"),
    ipHash: text("ip_hash"),
    deviceHash: text("device_hash"),
    turnstileAction: text("turnstile_action"),
    turnstileHostname: text("turnstile_hostname"),
    referralId: uuid("referral_id"),
    metadata: jsonb("metadata"),
    qualifiedAt: timestamp("qualified_at", { mode: "date", withTimezone: true }),
    createdAt: timestamp("created_at", { mode: "date", withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { mode: "date", withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index("reward_events_user_type_status_idx").on(table.userId, table.type, table.status),
    index("reward_events_email_type_status_idx")
      .on(table.emailHash, table.type, table.status)
      .where(sql`${table.emailHash} IS NOT NULL`),
    index("reward_events_ip_type_status_qualified_idx")
      .on(table.ipHash, table.type, table.status, table.qualifiedAt)
      .where(sql`${table.ipHash} IS NOT NULL`),
    index("reward_events_device_type_status_idx")
      .on(table.deviceHash, table.type, table.status)
      .where(sql`${table.deviceHash} IS NOT NULL`),
  ],
);
