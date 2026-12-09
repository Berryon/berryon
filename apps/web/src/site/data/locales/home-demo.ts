// Copy for the homepage product demo (MONO Air launch). Every line here is shown inside real app
// components, so keep it to what Berryon actually does.

export type HomeDemoLocale = "en" | "zh-CN";

export interface HomeDemoCopy {
  projectName: string;
  productFile: string;
  productLabel: string;
  keyVisualLabel: string;
  sceneLabel: string;
  briefCompare: string;
  replyCompare: string;
  replyPick: string;
  briefKit: string;
  replyKit: string;
  briefLayers: string;
  replyLayers: string;
  briefVideo: string;
  replyVideo: string;
  lookNames: readonly [string, string, string];
  sceneName: string;
  videoName: string;
  layerNames: {
    desk: string;
    notebook: string;
    espresso: string;
    player: string;
    mono: string;
  };
}

export const homeDemoCopy: Record<HomeDemoLocale, HomeDemoCopy> = {
  en: {
    projectName: "MONO Air · Launch",
    productFile: "MONO_Air.png",
    productLabel: "MONO_Air",
    keyVisualLabel: "Key visual",
    sceneLabel: "Desk scene",
    briefCompare:
      "Launching next week. One key visual from each model: cool studio light, brushed aluminum and clear acrylic.",
    replyCompare:
      "On it. I'll keep the aluminum cups and clear acrylic band from your product shot and run the same brief on GPT-Image-2, Nano Banana 2 and Flux 2 Pro, side by side on the canvas.",
    replyPick:
      "The Nano Banana 2 version keeps the metal edge cleanest. I'd use it as the key visual.",
    briefKit:
      "Build the launch kit from this: three lookbook shots on a model, plus a wide desk scene.",
    replyKit:
      "Three 3:4 lookbook shots and one 16:9 desk scene are on the canvas, all matched to the key visual.",
    briefLayers: "Split the desk scene into layers.",
    replyLayers:
      "Done. The desk, notebook, espresso, player and MONO are now separate transparent layers.",
    briefVideo: "Turn the key visual into a launch film.",
    replyVideo: "The launch film is on the canvas. Press play to watch it.",
    lookNames: ["Look 01 · Profile", "Look 02 · Neck", "Look 03 · Front"],
    sceneName: "Desk scene",
    videoName: "MONO · Launch film",
    layerNames: {
      desk: "Clean desk",
      notebook: "Notebook",
      espresso: "Espresso",
      player: "Hi-Fi player",
      mono: "MONO",
    },
  },
  "zh-CN": {
    projectName: "MONO Air · 上新",
    productFile: "MONO_Air.png",
    productLabel: "MONO_Air",
    keyVisualLabel: "主视觉",
    sceneLabel: "桌面场景",
    briefCompare: "下周上新。三个模型各出一版主视觉：冷调影棚光，拉丝铝和透明亚克力的质感。",
    replyCompare:
      "收到。我会保留产品图里的铝制耳罩和透明亚克力头梁，用 GPT-Image-2、Nano Banana 2 和 Flux 2 Pro 各出一版，并排放在画布上。",
    replyPick: "Nano Banana 2 这版金属边最干净，建议用它做主视觉。",
    briefKit: "用它铺开上新物料：三张模特上身的 lookbook，再来一张桌面场景横图。",
    replyKit: "三张 3:4 的 lookbook 和一张 16:9 的桌面场景已经放在画布上，都和主视觉对齐了。",
    briefLayers: "把桌面场景拆成图层。",
    replyLayers: "拆好了。桌面、笔记本、咖啡、播放器和 MONO 现在是五个独立的透明图层。",
    briefVideo: "用主视觉做一条发布短片。",
    replyVideo: "发布短片已经放在画布上，点播放就能看。",
    lookNames: ["Look 01 · 侧脸", "Look 02 · 颈挂", "Look 03 · 正面"],
    sceneName: "桌面场景",
    videoName: "MONO · 发布短片",
    layerNames: {
      desk: "桌面",
      notebook: "笔记本",
      espresso: "咖啡",
      player: "播放器",
      mono: "MONO",
    },
  },
};
