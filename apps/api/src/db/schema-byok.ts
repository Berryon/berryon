import type { ByokProviderId } from "@repo/shared";
import { pgTable, text, timestamp, uniqueIndex, uuid } from "drizzle-orm/pg-core";
import { user } from "./schema";

export const userByokKeys = pgTable(
  "user_byok_keys",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    provider: text("provider").$type<ByokProviderId>().notNull(),
    encryptedKey: text("encrypted_key"),
    baseUrl: text("base_url"),
    model: text("model"),
    keyHint: text("key_hint"),
    createdAt: timestamp("created_at", { mode: "date", withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { mode: "date", withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [uniqueIndex("user_byok_keys_user_provider_idx").on(table.userId, table.provider)],
);
