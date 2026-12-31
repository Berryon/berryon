import type { UploadTransfer } from "@repo/shared";
import { boolean, index, integer, pgTable, text, timestamp, uuid } from "drizzle-orm/pg-core";
import { projects, user } from "./schema";

/** Upload receipts, including non-gallery task inputs. Final objects are never presigned for PUT. */
export const mediaUploads = pgTable(
  "media_uploads",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    projectId: uuid("project_id").references(() => projects.id, { onDelete: "cascade" }),
    purpose: text("purpose").$type<"canvas" | "mask" | "marketing">().notNull(),
    r2Key: text("r2_key").notNull().unique(),
    stagingKey: text("staging_key").notNull().unique(),
    filename: text("filename").notNull(),
    mimeType: text("mime_type").notNull(),
    declaredSize: integer("declared_size").notNull(),
    fileSize: integer("file_size"),
    width: integer("width"),
    height: integer("height"),
    confirmedAt: timestamp("confirmed_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [
    index("media_uploads_owner_idx").on(t.userId),
    index("media_uploads_cleanup_idx").on(t.confirmedAt, t.createdAt),
  ],
);

export const uploadTransfers = pgTable(
  "upload_transfers",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
    bytes: integer("bytes").notNull(),
    kind: text("kind").$type<UploadTransfer["kind"]>().notNull(),
    route: text("route").$type<UploadTransfer["route"]>().notNull(),
    outcome: text("outcome").$type<UploadTransfer["outcome"]>().notNull(),
    durationMs: integer("duration_ms").notNull(),
    relayFailure: text("relay_failure").$type<NonNullable<UploadTransfer["relayFailure"]>>(),
    country: text("country"),
    prefersChinese: boolean("prefers_chinese").notNull(),
  },
  (t) => [index("upload_transfers_created_at_idx").on(t.createdAt)],
);
