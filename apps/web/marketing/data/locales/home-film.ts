import type { HomeDemoLocale } from "./home-demo";

/** A caption line pair: the second line is set in italic, like the homepage headline. */
export type FilmCaption = readonly [string, string?];

export interface HomeFilmCopy {
  intro: string;
  introTarget: string;
  brief: FilmCaption;
  compare: FilmCaption;
  pick: FilmCaption;
  kit: FilmCaption;
  layers: FilmCaption;
  motion: FilmCaption;
  selfHost: FilmCaption;
  canvas: FilmCaption;
  endTitle: FilmCaption;
  endLicense: string;
  terminalTitle: string;
}

export const homeFilmCopy: Record<HomeDemoLocale, HomeFilmCopy> = {
  en: {
    intro: "The open-source alternative to",
    introTarget: "Lovart.",
    brief: ["One brief."],
    compare: ["Three models.", "Side by side."],
    pick: ["Pick one."],
    kit: ["The whole", "launch kit."],
    layers: ["Every layer,", "separate."],
    motion: ["Then it", "moves."],
    selfHost: ["Your keys.", "Your server."],
    canvas: ["One canvas."],
    endTitle: ["The open-source", "Lovart alternative."],
    endLicense: "Open source · AGPL-3.0",
    terminalTitle: "berryon — self-host",
  },
  "zh-CN": {
    intro: "一个开源的",
    introTarget: "Lovart。",
    brief: ["一句需求。"],
    compare: ["三个模型，", "并排比。"],
    pick: ["挑一张。"],
    kit: ["整套", "上新物料。"],
    layers: ["每一层，", "都拆得开。"],
    motion: ["再让它", "动起来。"],
    selfHost: ["你的 Key，", "你的服务器。"],
    canvas: ["一张画布。"],
    endTitle: ["开源版", "Lovart"],
    endLicense: "开源 · AGPL-3.0",
    terminalTitle: "berryon — 自部署",
  },
};
