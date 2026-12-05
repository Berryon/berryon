import { vi } from "vitest";

// Fail immediately if a unit test grows a real database dependency.
vi.mock("../db", () => {
  throw new Error(
    "Database access is forbidden in unit tests; move this test to the database project.",
  );
});
