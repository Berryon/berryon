import { ERROR_CODES } from "@repo/shared";
import { expect, it } from "vitest";
import { generationPolicyNotice, isGenerationPolicyBlock } from "./generation-policy";

it("stops only on an explicit content block, never on free-form provider text", () => {
  const action = {
    toolName: "generate_image",
    toolCallId: "call",
    errorCode: ERROR_CODES.GENERATION_CONTENT_BLOCKED,
  };
  expect(isGenerationPolicyBlock({ ...action, status: "error" })).toBe(true);
  expect(isGenerationPolicyBlock({ ...action, status: "retry" })).toBe(false);
  expect(
    isGenerationPolicyBlock({
      ...action,
      status: "error",
      errorCode: "TIMEOUT",
      error: action.errorCode,
    }),
  ).toBe(false);
});

it.each([
  ["生成图片", "未提交", "画布"],
  ["Generate", "No generation task", "canvas"],
])("preserves earlier submissions in the refusal for %s", (language, none, partial) => {
  expect(generationPolicyNotice(language, false)).toContain(none);
  expect(generationPolicyNotice(language, true)).toContain(partial);
  expect(generationPolicyNotice(language, true)).not.toContain(none);
});
