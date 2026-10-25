import type { MarketingLocale } from "../lib/i18n";

/** Published pair already on the character-sheet CDN manifest. */
export const characterSheetProofAssets = {
  sourceSrc: "/character-sheet-examples/anime-reference.webp",
  sourceWidth: 720,
  sourceHeight: 900,
  sheetSrc: "/character-sheet-examples/fantasy-ranger.webp",
  sheetWidth: 1536,
  sheetHeight: 1024,
} as const;

const proofCopy = {
  en: {
    sourceLabel: "Character",
    sheetLabel: "Turnaround sheet",
    sourceAlt:
      "Full-body anime ranger in a forest, the character reference for the turnaround sheet",
    caption: "Same ranger: one reference pose, then a multi-view turnaround sheet.",
    turnaroundTitle: "Turnaround and reference sheet",
  },
  "zh-CN": {
    sourceLabel: "角色",
    sheetLabel: "转面设定表",
    sourceAlt: "森林中的全身动漫游侠，用作转面设定表的角色参考",
    caption: "同一名游侠：一张参考姿势，旁边是多视角转面设定表。",
    turnaroundTitle: "转面与设定参考表",
  },
  ja: {
    sourceLabel: "キャラクター",
    sheetLabel: "ターンアラウンド設定表",
    sourceAlt: "森に立つ全身のアニメレンジャー。ターンアラウンド設定表のキャラクター参考",
    caption: "同じレンジャーです。参考の一ポーズと、多視点のターンアラウンド設定表。",
    turnaroundTitle: "ターンアラウンドと設定表",
  },
  ko: {
    sourceLabel: "캐릭터",
    sheetLabel: "턴어라운드 시트",
    sourceAlt: "숲 속에 선 전신 애니메이션 레인저. 캐릭터 턴어라운드 시트의 참고 이미지",
    caption: "같은 레인저입니다. 참고 포즈 하나와, 여러 각도의 캐릭터 턴어라운드 시트.",
    turnaroundTitle: "캐릭터 턴어라운드와 레퍼런스 시트",
  },
} as const satisfies Record<
  MarketingLocale,
  {
    sourceLabel: string;
    sheetLabel: string;
    sourceAlt: string;
    caption: string;
    turnaroundTitle: string;
  }
>;

export function getCharacterSheetProofCopy(locale: MarketingLocale) {
  return proofCopy[locale];
}
