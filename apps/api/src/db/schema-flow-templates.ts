import { index, integer, jsonb, pgTable, text, timestamp, uuid } from "drizzle-orm/pg-core";
import { user } from "./schema";

/**
 * Reusable canvas templates (OR07/AS12/AS13): a normalized slice of a flow document.
 * `payload` is validated against the shared flowTemplatePayloadSchema before insert.
 */
export const flowTemplates = pgTable(
  "flow_templates",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    name: text("name").notNull(),
    description: text("description").notNull().default(""),
    nodeCount: integer("node_count").notNull(),
    edgeCount: integer("edge_count").notNull(),
    payload: jsonb("payload").notNull(),
    createdAt: timestamp("created_at", { mode: "date", withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { mode: "date", withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index("idx_flow_templates_user_id").on(table.userId),
    index("idx_flow_templates_user_updated").on(table.userId, table.updatedAt),
  ],
);
