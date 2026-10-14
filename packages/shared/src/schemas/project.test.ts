import { describe, expect, it } from "vitest";
import {
  createProjectSchema,
  projectIdSchema,
  updateProjectQuerySchema,
  updateProjectSchema,
} from "./project";

describe("project contracts after Zod migration", () => {
  it("preserves UUID-shaped historical IDs and rejects malformed IDs", () => {
    const id = "11111111-1111-1111-1111-111111111111";
    expect(projectIdSchema.parse({ id })).toEqual({ id });
    expect(projectIdSchema.safeParse({ id: "not-a-uuid" }).success).toBe(false);
  });

  it("defaults new projects to private without adding fields to partial updates", () => {
    expect(createProjectSchema.parse({ name: "Canvas" })).toEqual({
      name: "Canvas",
      isPublic: false,
    });
    expect(updateProjectSchema.parse({})).toEqual({});
  });

  it("keeps full PATCH responses by default and requires an explicit metadata opt-in", () => {
    expect(updateProjectQuerySchema.parse({})).toEqual({ response: "full" });
    expect(updateProjectQuerySchema.parse({ response: "metadata" })).toEqual({
      response: "metadata",
    });
    expect(updateProjectQuerySchema.parse({ response: "full" })).toEqual({ response: "full" });
    expect(updateProjectQuerySchema.safeParse({ response: "unknown" }).success).toBe(false);
  });
});
