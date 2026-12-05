import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

const migrationPath = path.resolve(
  import.meta.dirname,
  "../../drizzle/0024_agent_observability_reviews.sql",
);

describe("Agent event sequence migration", () => {
  it("backfills historical events deterministically before enabling the sequence default", () => {
    const sql = fs.readFileSync(migrationPath, "utf8");

    expect(sql).toMatch(/ROW_NUMBER\(\) OVER \(ORDER BY "created_at", "id"\)/);
    expect(sql).toContain('ALTER SEQUENCE "agent_events_sequence_seq" OWNED BY');
    expect(sql).toContain("SET DEFAULT nextval('agent_events_sequence_seq')");
    expect(sql).toContain('CREATE UNIQUE INDEX "agent_events_sequence_unique"');
  });
});
