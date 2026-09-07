import { describe, expect, it } from "vitest";
import { createProjectSchema, projectIdSchema, updateProjectSchema } from "./project";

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
});
