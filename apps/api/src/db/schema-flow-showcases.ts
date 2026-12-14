import type {
  FlowShowcaseLocalizedCopy,
  FlowShowcaseSummary,
  FlowShowcaseVisibility,
  NodeFlowDocument,
} from "@repo/shared";
import { index, integer, jsonb, pgTable, text, timestamp, uuid } from "drizzle-orm/pg-core";
import { user } from "./schema";

export const flowShowcases = pgTable(
  "flow_showcases",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    createdBy: text("created_by")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    copy: jsonb("copy").$type<FlowShowcaseLocalizedCopy>().notNull(),
    // Both card URLs and media inside the document are stored as durable object keys.
    filmUrl: text("film_url").notNull(),
    coverUrl: text("cover_url").notNull(),
    runtimeSeconds: integer("runtime_seconds").notNull(),
    aspectRatio: text("aspect_ratio").notNull(),
    visibility: text("visibility").$type<FlowShowcaseVisibility>().notNull().default("admin"),
    sortOrder: integer("sort_order").notNull().default(0),
    nodeCount: integer("node_count").notNull(),
    nodeTypeCounts: jsonb("node_type_counts")
      .$type<FlowShowcaseSummary["nodeTypeCounts"]>()
      .notNull(),
    document: jsonb("document").$type<NodeFlowDocument>().notNull(),
    mediaKeys: text("media_keys").array().notNull(),
    createdAt: timestamp("created_at", { mode: "date", withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { mode: "date", withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index("idx_flow_showcases_list").on(table.sortOrder, table.createdAt.desc()),
    index("idx_flow_showcases_media_keys").using("gin", table.mediaKeys),
  ],
);
