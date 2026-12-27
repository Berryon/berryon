import { afterEach, describe, expect, it } from "vitest";
import {
  classifyGenerationPromptBlock,
  classifyNudityRequest,
  extractGenerationPromptTexts,
  extractRequestedPrompt,
  GENERATION_PROMPT_POLICY_VERSION,
  getGenerationPromptPolicyVersion,
  isGenerationPromptBlocked,
} from "./generation-prompt-policy";
import {
  registerSecurityPolicyProvider,
  resetSecurityPolicyProvider,
} from "./security-policy-registry";

describe("generation prompt policy", () => {
  afterEach(() => {
    resetSecurityPolicyProvider();
  });

  it("extracts prompt and negativePrompt texts cleanly across payload shapes", () => {
    expect(
      extractGenerationPromptTexts({ prompt: "sunset landscape", negativePrompt: "blurry" }),
    ).toEqual(["sunset landscape", "blurry"]);
    expect(
      extractGenerationPromptTexts(
        { payload: { prompt: "sunset", negativePrompt: "text" } },
        "moderation",
      ),
    ).toEqual(["sunset\n\nAvoid: text"]);
    expect(extractRequestedPrompt({ payload: { prompt: "studio portrait" } })).toBe(
      "studio portrait",
    );
  });

  it("uses the open-source default no-op lexical policy unless an extension provider registers", () => {
    expect(getGenerationPromptPolicyVersion()).toBe(GENERATION_PROMPT_POLICY_VERSION);
    expect(classifyGenerationPromptBlock({ prompt: "ordinary prompt" })).toBeNull();
    expect(classifyNudityRequest("ordinary prompt")).toBeNull();
    expect(isGenerationPromptBlocked({ prompt: "ordinary prompt" })).toBe(false);
  });

  it("delegates lexical and nudity classification to a registered content moderation provider", () => {
    registerSecurityPolicyProvider({
      contentModeration: {
        policyVersion: "custom-policy-v1",
        classifyPromptBlock: (request) =>
          extractRequestedPrompt(request).includes("blocked-token") ? "lexical" : null,
        classifyNudityRequest: (text) => (text.includes("blocked-nudity") ? "nudity" : null),
      },
    });

    expect(getGenerationPromptPolicyVersion()).toBe("custom-policy-v1");
    expect(classifyGenerationPromptBlock({ prompt: "contains blocked-token" })).toBe("lexical");
    expect(isGenerationPromptBlocked({ prompt: "contains blocked-token" })).toBe(true);
    expect(classifyNudityRequest("contains blocked-nudity")).toBe("nudity");
    expect(classifyGenerationPromptBlock({ prompt: "safe landscape" })).toBeNull();
  });
});
