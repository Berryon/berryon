import { describe, expect, it } from "vitest";
import { isApimartContentPolicyMessage } from "./apimart-content-policy";

describe("APIMart task content-policy message", () => {
  it("recognizes the observed task-status rejection with surrounding whitespace", () => {
    const message = "你的请求未通过内容安全审核，请调整提示词或输入素材后重试。";
    expect(isApimartContentPolicyMessage(message)).toBe(true);
    expect(isApimartContentPolicyMessage(`\n ${message} `)).toBe(true);
  });

  it("does not classify other failures or quoted input as a content-policy rejection", () => {
    for (const message of [
      undefined,
      null,
      403,
      "quota exhausted",
      "content safety service unavailable",
      "你的请求未通过内容安全审核服务的连接检查。",
      'Invalid input: "你的请求未通过内容安全审核，请调整提示词或输入素材后重试。"',
    ]) {
      expect(isApimartContentPolicyMessage(message)).toBe(false);
    }
  });
});
