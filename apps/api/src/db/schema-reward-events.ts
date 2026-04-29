import { integer, jsonb, pgTable, text, timestamp, uuid } from "drizzle-orm/pg-core";
import { user } from "./schema";

export const rewardEvents = pgTable("reward_events", {
  id: uuid("id").primaryKey().defaultRandom(),
  userId: text("user_id").references(() => user.id, { onDelete: "cascade" }),
  emailHash: text("email_hash"),
  type: text("type").notNull(),
  amount: integer("amount").notNull().default(0),
  status: text("status").notNull(),
  reason: text("reason"),
  ipHash: text("ip_hash"),
  turnstileAction: text("turnstile_action"),
  turnstileHostname: text("turnstile_hostname"),
  referralId: uuid("referral_id"),
  metadata: jsonb("metadata"),
  qualifiedAt: timestamp("qualified_at", { mode: "date", withTimezone: true }),
  createdAt: timestamp("created_at", { mode: "date", withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { mode: "date", withTimezone: true }).notNull().defaultNow(),
});
