// Copy for the homepage product demo (PULP Blood Orange launch). Every line here is shown inside
// real app components, so keep it to what Berryon actually does.

export type HomeDemoLocale = "en" | "zh-CN";

export type HomeDemoLayerKey =
  | "deck"
  | "ice"
  | "ice2"
  | "sunglasses"
  | "orange"
  | "glass"
  | "can"
  | "orange2";

export interface HomeDemoCopy {
  projectName: string;
  productFile: string;
  productLabel: string;
  keyVisualLabel: string;
  sceneLabel: string;
  briefCompare: string;
  replyCompare: string;
  replyChoose: string;
  briefKit: string;
  replyKit: string;
  briefLayers: string;
  replyLayers: string;
  briefVideo: string;
  replyVideo: string;
  /** Which poster the kit shows: the copy on it is in this language. */
  poster: "en" | "zh";
  kitNames: readonly [string, string, string, string, string];
  videoName: string;
  layerNames: Record<HomeDemoLayerKey, string>;
}

export const homeDemoCopy: Record<HomeDemoLocale, HomeDemoCopy> = {
  en: {
    projectName: "PULP · Launch",
    productFile: "PULP_can.png",
    productLabel: "PULP_can",
    keyVisualLabel: "Key visual",
    sceneLabel: "Scene",
    briefCompare:
      "PULP Blood Orange launches next week. One key visual from each model: cobalt blue, juicy blood orange, loud and bold.",
    replyCompare:
      "On it. Same brief and the same can on GPT Image 2.6, SeedDream 5.5 and Nano Banana 2, side by side on the canvas.",
    replyChoose:
      "All three are on the canvas. Pick the one you like best and I'll build the rest from it.",
    briefKit:
      "This one. Roll it out: a poster, a 9:16 story, two lifestyle shots and a wide scene.",
    replyKit:
      "Five pieces are on the canvas, all built from the key visual: poster, story, two lifestyle shots and a 16:9 scene.",
    briefLayers: "Split the scene into layers.",
    replyLayers:
      "Done. The pool deck, ice, sunglasses, oranges, glass and can are separate layers now.",
    briefVideo: "Turn the key visual into a 5-second launch film.",
    replyVideo: "The launch film is on the canvas. Press play to watch it.",
    poster: "en",
    kitNames: ["Poster", "Story · 9:16", "Rooftop", "Courtside", "Scene"],
    videoName: "PULP · Launch film",
    layerNames: {
      deck: "Pool deck",
      ice: "Ice",
      ice2: "Ice",
      sunglasses: "Sunglasses",
      orange: "Blood orange",
      glass: "Glass",
      can: "PULP can",
      orange2: "Blood orange",
    },
  },
  "zh-CN": {
    projectName: "PULP · 上新",
    productFile: "PULP_can.png",
    productLabel: "PULP_can",
    keyVisualLabel: "主视觉",
    sceneLabel: "场景图",
    briefCompare: "PULP 血橙气泡水下周上新。三个模型各出一版主视觉：钴蓝底、多汁血橙，要够大胆。",
    replyCompare:
      "收到。同一份需求、同一个罐子，用 GPT Image 2.6、SeedDream 5.5 和 Nano Banana 2 各出一版，并排放在画布上。",
    replyChoose: "三版都在画布上了。挑一版你最满意的，后面的物料都从它延展。",
    briefKit:
      "就用这版。铺开上新物料：一张海报、一张 9:16 的 Story、两张生活方式图，再来一张场景横图。",
    replyKit:
      "五张物料已经放在画布上，都从主视觉延展：海报、Story、两张生活方式图和一张 16:9 场景图。",
    briefLayers: "把场景图拆成图层。",
    replyLayers: "拆好了。泳池、冰块、墨镜、血橙、杯子和罐子现在都是独立图层。",
    briefVideo: "用主视觉做一条 5 秒的发布短片。",
    replyVideo: "发布短片已经放在画布上，点播放就能看。",
    poster: "zh",
    kitNames: ["海报", "Story · 9:16", "天台", "球场", "场景图"],
    videoName: "PULP · 发布短片",
    layerNames: {
      deck: "泳池",
      ice: "冰块",
      ice2: "冰块",
      sunglasses: "墨镜",
      orange: "血橙",
      glass: "杯子",
      can: "PULP 罐子",
      orange2: "血橙",
    },
  },
};
