import { eq } from "drizzle-orm";
import type { PostgresJsDatabase } from "drizzle-orm/postgres-js";
import { db } from "../../db";
import type * as schema from "../../db/schema";
import { paymentNotifications } from "../../db/schema";
import type { PaymentNotificationInput } from "./types";

export type PaymentNotificationRecord = typeof paymentNotifications.$inferSelect;

export type PaymentNotificationDatabase = Pick<
  PostgresJsDatabase<typeof schema>,
  "insert" | "select"
>;

/**
 * Minimal persistence for the API side of payment notifications: enqueue the outbox row and look
 * it up for runtime dispatch/recovery. Delivery is owned by the Cloudflare payment Workflow; the
 * legacy Worker poller and its team chat sender were removed in 2026-11.
 */
export class PaymentNotificationRepository {
  constructor(private readonly database: PaymentNotificationDatabase = db) {}

  async findById(id: string): Promise<PaymentNotificationRecord | null> {
    const [notification] = await this.database
      .select()
      .from(paymentNotifications)
      .where(eq(paymentNotifications.id, id));
    return notification ?? null;
  }

  async enqueue(input: PaymentNotificationInput): Promise<{
    created: boolean;
    notification: PaymentNotificationRecord;
  }> {
    const [inserted] = await this.database
      .insert(paymentNotifications)
      .values(input)
      .onConflictDoNothing({ target: paymentNotifications.dedupeKey })
      .returning();
    if (inserted) {
      return { created: true, notification: inserted };
    }

    const [existing] = await this.database
      .select()
      .from(paymentNotifications)
      .where(eq(paymentNotifications.dedupeKey, input.dedupeKey));
    if (!existing) {
      throw new Error("Payment notification enqueue conflict could not be resolved");
    }
    return { created: false, notification: existing };
  }
}
