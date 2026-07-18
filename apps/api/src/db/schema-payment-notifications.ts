import { index, integer, jsonb, pgEnum, pgTable, text, timestamp, uuid } from "drizzle-orm/pg-core";
import type {
  PaymentNotificationKind,
  PaymentNotificationPayload,
} from "../lib/payment-notifications/types";

export const paymentNotificationStatusEnum = pgEnum("payment_notification_status", [
  "pending",
  "processing",
  "sent",
  "failed",
]);

export const paymentNotifications = pgTable(
  "payment_notifications",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    dedupeKey: text("dedupe_key").notNull().unique(),
    kind: text("kind").$type<PaymentNotificationKind>().notNull(),
    payload: jsonb("payload").$type<PaymentNotificationPayload>().notNull(),
    status: paymentNotificationStatusEnum("status").notNull().default("pending"),
    attemptCount: integer("attempt_count").notNull().default(0),
    nextAttemptAt: timestamp("next_attempt_at", { mode: "date", withTimezone: true })
      .notNull()
      .defaultNow(),
    processingStartedAt: timestamp("processing_started_at", {
      mode: "date",
      withTimezone: true,
    }),
    lastError: text("last_error"),
    sentAt: timestamp("sent_at", { mode: "date", withTimezone: true }),
    createdAt: timestamp("created_at", { mode: "date", withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { mode: "date", withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index("payment_notifications_dequeue_idx").on(
      table.status,
      table.nextAttemptAt,
      table.createdAt,
    ),
  ],
);
