import { describe, expect, it } from "vitest";
import {
  getApimartFailureErrorCode,
  getApimartFailureReason,
  isApimartContentPolicyError,
} from "./apimart-task-failure";

// Shape of a real APIMart task failure (`GET /v1/tasks/{id}`, `data.error`).
function taskError(reason: string | undefined, message = "任意文案") {
  return { code: "task_failed", type: "task_failed", reason, message, param: "" };
}

describe("APIMart task failure classification", () => {
  it.each([
    ["content_policy_violation", "PROVIDER_CONTENT_POLICY"],
    ["invalid_parameter", "PROVIDER_INVALID_REQUEST"],
    ["unsupported_option", "PROVIDER_INVALID_REQUEST"],
    ["invalid_media", "INVALID_IMAGE_URL"],
    ["media_unreachable", "INVALID_IMAGE_URL"],
    ["generation_timeout", "TIMEOUT"],
    ["service_unavailable", "SERVICE_UNAVAILABLE"],
    ["delivery_failed", "PROVIDER_EXECUTION_FAILED"],
    ["internal_error", "PROVIDER_EXECUTION_FAILED"],
    ["unknown_error", "PROVIDER_EXECUTION_FAILED"],
  ])("maps the documented reason %s to %s", (reason, code) => {
    expect(getApimartFailureErrorCode(taskError(reason))).toBe(code);
  });

  it("classifies by reason whatever language or wording the message uses", () => {
    for (const message of [
      "你的请求未通过内容安全审核，请调整提示词或输入素材后重试。本次未生成图片，但模型提供方仍会对已审核的输入收费，因此本任务只收取输入部分费用，不收输出费用。",
      "生成的图片可能涉及版权内容，请调整提示词或参考图后重试。",
      "The generated image may involve copyrighted content. Please adjust the prompt.",
    ]) {
      expect(isApimartContentPolicyError(taskError("content_policy_violation", message))).toBe(
        true,
      );
    }
    expect(getApimartFailureReason(taskError(" Content_Policy_Violation "))).toBe(
      "content_policy_violation",
    );
  });

  it("never classifies from message text, code, or type alone", () => {
    for (const error of [
      taskError(undefined, "你的请求未通过内容安全审核，请调整提示词或输入素材后重试。"),
      taskError(undefined, "Content policy violation"),
      { code: "content_policy_violation", message: "blocked" },
      { type: "content_policy_violation" },
      "你的请求未通过内容安全审核",
      undefined,
      null,
      ["content_policy_violation"],
    ]) {
      expect(getApimartFailureErrorCode(error)).toBeNull();
      expect(isApimartContentPolicyError(error)).toBe(false);
    }
  });

  it("leaves undocumented reasons to the caller's generic failure", () => {
    expect(getApimartFailureErrorCode(taskError("new_reason_from_provider"))).toBeNull();
  });
});
