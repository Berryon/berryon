import { marketingAuthCopy } from "../../../marketing/data/locales/components.auth";

const copy = marketingAuthCopy["zh-CN"];

export const auth = {
  title: "登录 Berryon",
  description: copy.body,
  email: "邮箱地址",
  invalidEmail: "请输入有效的邮箱地址。",
  sendCode: "发送验证码",
  discordEmailUnverified: copy.discordEmailUnverified,
  accountNotLinked: copy.accountNotLinked,
  story: {
    label: "作品选集",
    pause: "暂停轮播",
    resume: "继续轮播",
    mono: { title: "MONO", caption: "一个原型，一张画布。" },
    sill: { title: "SILL", caption: "同一个标志，印在名片上，也挂在工作室门口。" },
    garment: { title: "换一块面料", caption: "保留夹克的版型，把棉布换成铁锈色羊毛。" },
    tram: { title: "末班电车", caption: "雨后的街头，用 Berryon Flow 拍一段电车夜行。" },
    flower: { title: "纸上花园", caption: "用几片彩纸，剪出一枝扶郎花、一只玻璃瓶和一道影子。" },
  },
  emailPlaceholder: copy.emailPlaceholder,
  separator: copy.separator,
  continueWithDiscord: copy.continueWithDiscord,
  continueWithGoogle: copy.continueWithGoogle,
  oauthCallbackSuccess: "登录成功，正在返回...",
  oauthCallbackFailed: "登录未完成，正在返回...",
  unsupportedEmailDomain:
    "请使用受支持的公共邮箱注册，例如 Gmail、Outlook、iCloud、Yahoo、Proton Mail、QQ 邮箱或 163 邮箱。",
  agreement: "继续即表示你同意我们的<terms>服务条款</terms>与<privacy>隐私政策</privacy>。",
  emailOtp: {
    verificationUnavailable: "邮箱安全验证暂时不可用，请稍后重试。",
    securityCheckFailed: "邮箱安全验证失败，请重新发送验证码。",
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
