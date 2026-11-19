export const auth = {
  title: "欢迎",
  description: "登录或创建你的账号以继续",
  email: "邮箱地址",
  invalidEmail: "请输入有效的邮箱地址。",
  sendCode: "发送验证码",
  orContinueWith: "或通过以下方式继续",
  continueWithGoogle: "使用 Google 继续",
  oauthCallbackSuccess: "登录成功，正在返回...",
  unsupportedEmailDomain:
    "请使用受支持的公共邮箱注册，例如 Gmail、Outlook、iCloud、Yahoo、Proton Mail、QQ 邮箱或 163 邮箱。",
  agreement: "继续即表示你同意我们的服务条款与隐私政策。",
  emailOtp: {
    checkEmail: "查看你的邮箱",
    sentTo: "我们已向 {{email}} 发送了验证码",
    codePlaceholder: "输入 6 位验证码",
    invalidCode: "验证码不正确，请核对后重试。",
    requestNewCode: "请重新获取验证码后再试。",
    verifyCode: "验证并登录",
    resendCode: "重新发送验证码",
    expiresIn: "验证码将在 10 分钟后过期。",
    useDifferentEmail: "使用其他邮箱",
  },
} as const;
