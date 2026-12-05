import { expect, it } from "vitest";
import { browseGenerationTasksSchema } from "./generation-task";

it("requires a project and an explicit boolean to request unapplied Agent decompositions", () => {
  const projectId = "83f72b25-6c05-4d5c-92a7-9d7749c2e035";
  const request = { projectId, unappliedAgentDecompositions: true };
  expect(browseGenerationTasksSchema.parse(request)).toMatchObject(request);
  expect(browseGenerationTasksSchema.parse({ projectId })).not.toHaveProperty(
    "unappliedAgentDecompositions",
  );
  expect(
    browseGenerationTasksSchema.safeParse({ unappliedAgentDecompositions: true }).success,
  ).toBe(false);
  expect(
    browseGenerationTasksSchema.safeParse({ projectId, unappliedAgentDecompositions: "true" })
      .success,
  ).toBe(false);
});
