import { index, integer, pgTable, text, timestamp, uniqueIndex, uuid } from "drizzle-orm/pg-core";
import { user } from "./schema";

/**
 * Auditable admission record for one text-to-speech job.
 *
 * The route admits a request before calling the provider, so this row is the durable
 * idempotency/budget/cost ledger: `(user_id, request_key)` is unique, the status machine is
 * pending → succeeded | failed, and retries reuse the same row while incrementing `attempt_count`.
 */
export type TtsRequestStatus = "pending" | "succeeded" | "failed";

export const ttsRequests = pgTable(
  "tts_requests",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    // Client-generated idempotency key; the server generates one when the request omits it.
    requestKey: text("request_key").notNull(),
    status: text("status").$type<TtsRequestStatus>().notNull().default("pending"),
    attemptCount: integer("attempt_count").notNull().default(1),
    // Plain uuid rather than an assets FK: a deleted asset must stay detectable, so a replay
    // can answer 409 instead of returning a dangling id.
    assetId: uuid("asset_id"),
    errorCode: text("error_code"),
    // Lease for the current attempt. Stale-pending takeover must compare against THIS timestamp,
    // not the original created_at, otherwise a retry that entered the provider can be taken over
    // again immediately (R1).
    lastAttemptAt: timestamp("last_attempt_at", { mode: "date", withTimezone: true })
      .notNull()
      .defaultNow(),
    // Provider result identity captured as soon as synthesis succeeds. A later download / storage
    // failure retries only this URL instead of paying for a second synthesis (R2). Nulled when the
    // stored URL is known to be expired so a later attempt may synthesize again.
    providerAudioUrl: text("provider_audio_url"),
    createdAt: timestamp("created_at", { mode: "date", withTimezone: true }).notNull().defaultNow(),
    completedAt: timestamp("completed_at", { mode: "date", withTimezone: true }),
  },
  (table) => [
    uniqueIndex("tts_requests_user_request_key_idx").on(table.userId, table.requestKey),
    index("idx_tts_requests_user_created").on(table.userId, table.createdAt),
  ],
);
