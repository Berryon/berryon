import type { MarketingLocale } from "../../lib/i18n";

/** Launch copy for the active release campaign, reused by the app bar and the marketing teaser. */
export const releaseCampaignLaunchCopy = {
  en: {
    newLabel: "NEW",
    announcement: "Seedream 5.5",
    learn: "Explore",
    title: "Edit the same image, round after round.",
    description:
      "Seedream 5.5 holds untouched areas in place between rounds, sets dense small text more accurately, and renders skin and light more like a photograph.",
    action: "Open Seedream 5.5",
    before: "One source still",
    after: "After three successive edits",
  },
  "zh-CN": {
    newLabel: "NEW",
    announcement: "Seedream 5.5",
    learn: "了解新模型",
    title: "同一张图，改上一百轮。",
    description:
      "Seedream 5.5 在轮与轮之间保持未改动区域，密集的小字更准确，皮肤和光线更接近真实照片。",
    action: "打开 Seedream 5.5",
    before: "同一张原始静帧",
    after: "连续三轮编辑之后",
  },
  ja: {
    newLabel: "NEW",
    announcement: "Seedream 5.5",
    learn: "詳しく見る",
    title: "同じ画像を、100 回編集する。",
    description:
      "Seedream 5.5 は編集を重ねても未編集の領域を保ち、密な小さい文字の精度と、肌・光の写実性を高めました。",
    action: "Seedream 5.5 を見る",
    before: "1枚の元画像",
    after: "3回続けて編集した後",
  },
  ko: {
    newLabel: "NEW",
    announcement: "Seedream 5.5",
    learn: "새 모델 보기",
    title: "같은 이미지를 백 번 편집하세요.",
    description:
      "Seedream 5.5 는 편집을 반복해도 손대지 않은 영역을 유지하고, 빽빽한 작은 글자와 피부·빛의 사실감을 높였습니다.",
    action: "Seedream 5.5 열기",
    before: "원본 한 장",
    after: "세 번 연속 편집한 뒤",
  },
} satisfies Record<MarketingLocale, Record<string, string>>;
