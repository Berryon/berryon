import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";

const migration = readFileSync(
  resolve(import.meta.dirname, "../../drizzle/0024_agent_observability_reviews.sql"),
  "utf8",
);

describe("Agent Run review migration", () => {
  it("creates one review per Run with bounded score constraints", () => {
    expect(migration).toContain('CREATE TABLE "agent_run_reviews"');
    expect(migration).toContain('"run_id" uuid PRIMARY KEY NOT NULL');
    for (const constraint of [
      "agent_run_reviews_result_score_check",
      "agent_run_reviews_visual_richness_score_check",
      "agent_run_reviews_process_score_check",
    ]) {
      expect(migration).toContain(`CONSTRAINT "${constraint}"`);
      expect(migration).toContain("BETWEEN 1 AND 5");
    }
  });

  it("cascades Run or reviewer deletion without blocking account cleanup", () => {
    expect(migration).toMatch(/FOREIGN KEY \("run_id"\).*"agent_runs"\("id"\) ON DELETE cascade/);
    expect(migration).toMatch(
      /FOREIGN KEY \("reviewer_user_id"\).*"user"\("id"\) ON DELETE cascade/,
    );
  });
});
