// shortcut: APIMart's zh task status has no policy-specific code; add verified messages if it changes.
export function isApimartContentPolicyMessage(message: unknown): boolean {
  return (
    typeof message === "string" &&
    message.trim() === "你的请求未通过内容安全审核，请调整提示词或输入素材后重试。"
  );
}
