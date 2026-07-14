import { describe, expect, it } from "vitest";
import { resolveAgentImageRequestDefaults } from "./generation-defaults";

describe("agent image request defaults", () => {
  it("uses the provider output count for fixed-output Midjourney models", () => {
    expect(resolveAgentImageRequestDefaults("midjourney-v8.2", "4:5", 1)).toMatchObject({
      aspectRatio: "4:5",
      numberOfImages: 4,
    });
  });
});
