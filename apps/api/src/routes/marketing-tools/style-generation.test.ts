import { isImageGenerationMarketingToolSlug } from "@repo/shared";
import { expect, it } from "vitest";
import {
  defaultMarketingRatio,
  REFERENCE_IMAGE_TOOL_SLUGS,
  resolveStyleGeneration,
} from "./style-generation";

it("only requires image references for enabled tools", () => {
  expect([...REFERENCE_IMAGE_TOOL_SLUGS].every(isImageGenerationMarketingToolSlug)).toBe(true);
  expect(defaultMarketingRatio("ai-logo-generator")).toBe("4:5");
});
it("applies the server prompt while retaining other request fields", () => {
  const data = { toolSlug: "ai-logo-generator", prompt: "input", count: 1 };
  expect(resolveStyleGeneration(data, { prompt: "template" })).toEqual({
    ...data,
    prompt: "template",
  });
});
