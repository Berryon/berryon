import { describe, expect, it } from "vitest";
import {
  isApimartContentPolicyError,
  isApimartContentPolicyMessage,
} from "./apimart-content-policy";

describe("APIMart task content-policy ACL classifier", () => {
  it("recognizes legacy and 77-char Chinese refusals with billing disclaimer", () => {
    const legacy = "你的请求未通过内容安全审核，请调整提示词或输入素材后重试。";
    const withBilling =
      "你的请求未通过内容安全审核，请调整提示词或输入素材后重试。（上游收取已审核输入费用、本次仅收输入费不收输出费）";
    const politePronoun =
      "您的请求未通过内容安全审核，请调整提示词或输入素材后重试。（上游收取已审核输入费用、本次仅收输入费不收输出费）";

    expect(isApimartContentPolicyMessage(legacy)).toBe(true);
    expect(isApimartContentPolicyMessage(`\n ${legacy} `)).toBe(true);
    expect(isApimartContentPolicyMessage(withBilling)).toBe(true);
    expect(isApimartContentPolicyError(withBilling)).toBe(true);
    expect(isApimartContentPolicyError(politePronoun)).toBe(true);
  });

  it("recognizes English refusals and structured policy error codes or types", () => {
    for (const payload of [
      "Your request was rejected as a result of our safety system.",
      "Submit failed: Content Policy Violation in prompt",
      "The prompt violates our content policy.",
      "Your request failed content safety review.",
      "The prompt did not pass content moderation.",
      { code: "content_policy_violation", message: "task_failed" },
      { code: "IMAGE_CONTENT_POLICY_VIOLATION", message: "blocked" },
      { type: "content_filter", message: "filtered" },
      { type: "safety_rejected" },
      { code: "moderation_blocked", message: "generic message" },
      {
        code: "task_failed",
        message:
          "你的请求未通过内容安全审核，请调整提示词或输入素材后重试。（上游收取已审核输入费用、本次仅收输入费不收输出费）",
      },
    ]) {
      expect(isApimartContentPolicyError(payload)).toBe(true);
    }
  });

  it("does not classify generic failures, technical errors, or quoted input as policy rejections", () => {
    for (const payload of [
      undefined,
      null,
      403,
      "quota exhausted",
      "content safety service unavailable",
      "你的请求未通过内容安全审核服务的连接检查。",
      "你的请求未通过内容安全审核，服务不可用",
      "Content policy violation check timed out",
      'Invalid input: "你的请求未通过内容安全审核，请调整提示词或输入素材后重试。"',
      { code: "task_failed", message: "upstream generation failed" },
      { code: "timeout", message: "request timed out" },
      { type: "rate_limit_exceeded", message: "too many requests" },
    ]) {
      expect(isApimartContentPolicyError(payload)).toBe(false);
      expect(isApimartContentPolicyMessage(payload)).toBe(false);
    }
  });
});
