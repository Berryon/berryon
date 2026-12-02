import { marketingAuthCopy } from "../../../marketing/data/locales/components.auth";

const copy = marketingAuthCopy["zh-CN"];

export const auth = {
  title: "登录 Berryon",
  description: copy.body,
  email: "邮箱地址",
  invalidEmail: "请输入有效的邮箱地址。",
  sendCode: "发送验证码",
  moreOptions: "更多登录方式",
  story: {
    caption: "一台研发素机，一张画布。",
    portrait: "模特佩戴 MONO 耳机的侧面肖像",
    prototype: "工程样机",
    finished: "广告成片",
  },
  emailPlaceholder: copy.emailPlaceholder,
  separator: copy.separator,
  continueWithGoogle: copy.continueWithGoogle,
  oauthCallbackSuccess: "登录成功，正在返回...",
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
