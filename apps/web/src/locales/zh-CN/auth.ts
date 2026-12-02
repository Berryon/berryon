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
    carousel: "轮播",
    slideType: "幻灯片",
    slide: "{{title}}，第 {{position}} 张，共 {{total}} 张",
    pause: "暂停轮播",
    resume: "继续轮播",
    prompt: "提示词",
    compare: "对比调整前和调整后",
    share: "调整前占 {{before}}%，调整后占 {{after}}%",
    mono: {
      title: "MONO",
      caption: "从银色耳机原型到摄影棚里的模特侧像。",
      prompt: "让模特侧身戴上这副耳机，露出耳罩上的小红点。",
    },
    sill: {
      title: "SILL",
      caption: "同一个标志，印在名片上，也挂在工作室门口。",
      prompt: "把这个文字标志用在名片和工作室的门上。",
    },
    cover: {
      title: "AVRELINE",
      caption: "在时装人像上排入刊名和两行封面标题。",
      prompt: "做成 AVRELINE 时装杂志封面，在留白处排两行小标题，保留照片的胶片质感。",
    },
    product: {
      title: "SALT & STONE",
      caption: "摄影棚产品照与户外广告照片。",
      prompt:
        "晴朗蓝天下低角度仰拍，在硬朗日光里把这瓶沐浴露贴在带着泡沫的湿润肩头，回眸看向镜头。",
    },
    removal: {
      title: "陶瓷静物",
      caption: "浅色洞石台面上的釉面花瓶。",
      prompt: "去掉蓝色塑料杯和它的影子，补全下面的石材纹理。",
    },
    tram: {
      title: "末班电车",
      caption: "一辆驶过雨后街头的电车。",
      prompt: "夜幕降临后，跟拍末班电车驶过被雨水打湿的街道。",
    },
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
