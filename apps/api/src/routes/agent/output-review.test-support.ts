import { beforeEach, vi } from "vitest";
import * as outputReview from "./output-review";
import { acceptOutput } from "./output-review.test-helpers";

// Keep scripted agent turns independent of the classifier provider in runtime tests.
export const classifyStep = vi.fn(acceptOutput);
beforeEach(() => {
  classifyStep.mockReset();
  vi.spyOn(outputReview, "reviewWithModel").mockReturnValue(classifyStep);
  vi.spyOn(outputReview, "reviewWithAdapter").mockReturnValue(classifyStep);
});
