export const productListingMeta = {
  en: {
    title: "Berryon | Open-source AI design and video production",
    description:
      "Design graphics with an AI agent on an infinite canvas. Connect nodes to generate shots, arrange them on a timeline and export a short film.",
    socialDescription: "An open-source design canvas and node-based video editor in one workspace.",
  },
  "zh-CN": {
    title: "Berryon｜开源 AI 设计与视频制作工作台",
    description:
      "在无限画布上与设计 Agent 一起制作海报，再用视频画布连接节点、生成镜头，在时间轴上编排并导出短片。",
    socialDescription: "用无限画布做设计，用节点画布做视频。支持 Docker 自部署。",
  },
} as const;

export function listingSocialDescription(seo: {
  description: string;
  socialDescription?: string;
}): string {
  return seo.socialDescription ?? seo.description;
}
