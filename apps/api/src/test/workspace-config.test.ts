import { expect, test } from "vitest";
import { databaseProjects, workerDatabaseName, workerDatabasePattern } from "./workspace-config";

test("registered projects have distinct, literal database prefixes", () => {
  expect(databaseProjects({ reports: "report_" }).get("reports")).toBe("report_");
  const invalid: Record<string, string>[] = [
    { reports: ".*" },
    { reports: "rollback_" },
    { database: "db_" },
  ];
  for (const extra of invalid) expect(() => databaseProjects(extra)).toThrow();
});

test("cleanup matches only this worktree's workers, including legacy names", () => {
  const pattern = new RegExp(workerDatabasePattern("berryon_test_abc"));
  expect(workerDatabaseName("berryon_test_abc", "rollback-database", "2")).toBe(
    "berryon_test_abc_rollback_2_test",
  );
  expect(pattern.test("berryon_test_abc_rollback_2_test")).toBe(true);
  expect(pattern.test("berryon_test_abc_1")).toBe(true);
  expect(pattern.test("berryon_test_def_1_test")).toBe(false);
  expect(() => workerDatabaseName("berryon_test_abc", "unknown", "1")).toThrow();
});
