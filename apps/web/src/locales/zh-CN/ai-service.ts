export const aiNeeds = {
  source: "使用 Berryon Cloud，或添加自己的 API 密钥，就可以开始创作。",
  cloudBalance: "Berryon 余额不够这次使用，请充值后重试。",
  cloudSignIn: "请登录 Berryon 账号，然后重试。",
  cloudUnreachable: "暂时连不上 Berryon Cloud，请检查网络连接后重试。",
  cloudUpload: "网络太慢或不稳定，素材没能传上去，这次没有扣费。请重试，或换小一点的文件。",
  cloudFeature: "Berryon Cloud 暂不支持这个功能，你可以改用自己的 API 密钥。",
} as const;

export const priceChanged = "价格有变化，请确认后重试。";

export const aiNeedTitles = {
  sourceTitle: "选择如何使用 AI",
  cloudBalanceTitle: "余额不足",
  cloudSignInTitle: "登录后即可使用 Berryon Cloud",
  cloudUnreachableTitle: "网络连接有问题",
  cloudUploadTitle: "素材上传失败",
  cloudFeatureTitle: "Berryon Cloud 还不支持",
} as const;

export const aiSteps = {
  useCloud: "使用 Berryon Cloud",
  addKeys: "添加 API 密钥",
  topUp: "充值",
  signIn: "登录",
  openSettings: "打开设置",
  cloudOn: "已切换到 Berryon Cloud，现在可以重新开始。",
  failed: "操作没有成功，请重试。",
} as const;

export const desktopAccount = {
  loadFailed: {
    title: "暂时无法确认你的账号",
    body: "你的作品仍然保存在这台电脑上。",
    action: "重试",
  },
  signIn: {
    title: "登录 Berryon",
    body: "没有账号？登录时会自动创建。",
    local: "你的作品只保存在这台电脑上。",
    action: "用浏览器登录",
    methods: "支持 Google、Discord 和邮箱验证码",
  },
  waiting: {
    title: "请在浏览器中完成登录",
    body: "登录完成后，Berryon 会自动打开。",
    again: "重新打开浏览器",
    cancel: "取消",
  },
  verify: {
    title: "请先连接网络",
    body: "Berryon 每 30 天需要联网确认一次账号。",
    action: "重新检查",
    other: "重新登录",
  },
  outdated: {
    action: "下载最新版本",
    retry: "重试",
  },
  errors: {
    timeout: "登录超时，请重试。",
    denied: "你在浏览器中取消了登录。",
    network: "暂时连不上 Berryon，请检查网络连接。",
    client_outdated: "当前版本过旧，无法登录。",
    failed: "操作没有成功，请重试。",
  },
  choose: {
    title: "你想怎么使用 AI？",
    body: "以后可以随时在设置里更改。",
    cloud: {
      title: "Berryon Cloud",
      points: {
        setup: "不用配置，直接能用",
        models: "包含图片、视频和 Agent",
        price: "用多少扣多少，余额与网页版通用",
      },
      action: "使用 Cloud",
    },
    keys: {
      title: "自己的 API 密钥",
      points: {
        price: "费用直接付给模型服务商",
        models: "能用的模型取决于你的密钥",
        storage: "密钥加密保存在这台电脑上",
      },
      action: "添加密钥",
    },
    skip: "暂时跳过",
    signedInAs: "已登录：{{email}}",
  },
} as const;
