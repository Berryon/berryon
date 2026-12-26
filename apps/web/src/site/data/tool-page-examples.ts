import type { MarketingLocale } from "../lib/i18n";
import { getAgeFilterExamples } from "./age-filter-examples";
import {
  getPhotoRestorationExamples,
  getProductPhotographyExamples,
} from "./commercial-tool-examples";
import {
  getBaldFilterExamples,
  getBuzzCutFilterExamples,
  getHairColorExamples,
} from "./filter-examples";
import { backgroundRemoverExampleSection } from "./tool-page-background-remover-examples";
import { upscaleExampleSection } from "./tool-page-upscale-examples";

type LocalizedText = {
  en: string;
  "zh-CN"?: string;
  ja?: string;
  ko?: string;
};

type RawExample = {
  afterAlt: string | LocalizedText;
  afterSrc: string;
  beforeAlt: string | LocalizedText;
  beforeSrc: string;
  note: LocalizedText;
  placement?: "review";
  title: LocalizedText;
};

export type RawExampleSection = {
  afterLabel: LocalizedText;
  backdropCheckerboard?: LocalizedText;
  backdropDark?: LocalizedText;
  backdropLabel?: LocalizedText;
  beforeLabel: LocalizedText;
  body: LocalizedText;
  eyebrow: LocalizedText;
  examples: RawExample[];
  title: LocalizedText;
};

type RawGalleryExample = {
  alt: LocalizedText;
  note: LocalizedText;
  src: string;
  structure: LocalizedText;
  title: LocalizedText;
};

type RawGallerySection = {
  body: LocalizedText;
  examples: RawGalleryExample[];
  title: LocalizedText;
};

export type ToolPageExample = {
  aspectRatio?: string;
  afterAlt: string;
  afterSrc: string;
  beforeAlt: string;
  beforeSrc: string;
  note: string;
  placement?: "review";
  title: string;
};

export type ToolPageExampleSection = {
  afterLabel: string;
  backdropCheckerboard?: string;
  backdropDark?: string;
  backdropLabel?: string;
  beforeLabel: string;
  body: string;
  eyebrow: string;
  examples: ToolPageExample[];
  title: string;
};

export type ToolPageGallerySection = {
  body: string;
  examples: Array<{
    alt: string;
    note: string;
    src: string;
    structure: string;
    title: string;
  }>;
  title: string;
};

const sections: Record<string, RawExampleSection> = {
  "ai-background-remover": backgroundRemoverExampleSection,
  "ai-watermark-remover": {
    eyebrow: {
      en: "ON STILLS YOU CAN EDIT",
      "zh-CN": "你有权编辑的画面",
      ja: "編集できる静止画",
      ko: "편집할 수 있는 스틸",
    },
    title: {
      en: "Sneaker proofs, travel photos, desk renders.",
      "zh-CN": "球鞋商品图、旅行照片、桌面渲染。",
      ja: "スニーカー校正、旅の写真、デスクのレンダー。",
      ko: "스니커 교정본, 여행 사진, 데스크 렌더.",
    },
    body: {
      en: "Only for images you own or may edit. Stock watermarks, signatures, and copyright lines stay.",
      "zh-CN": "只用于你拥有或可以编辑的图片。图库水印、签名和版权行会留下来。",
      ja: "所有または編集できる画像だけ。ストックの透かし、署名、著作権表示は残します。",
      ko: "소유했거나 편집할 수 있는 이미지만. 스톡 워터마크, 서명, 저작권 표시는 남습니다.",
    },
    beforeLabel: { en: "MARKED", "zh-CN": "有标记", ja: "マークあり", ko: "표시 있음" },
    afterLabel: { en: "REMOVED", "zh-CN": "已去除", ja: "除去後", ko: "제거 후" },
    examples: [
      {
        title: {
          en: "Sneaker proof stamp",
          "zh-CN": "球鞋校样章",
          ja: "スニーカーの校正印",
          ko: "스니커 교정 스탬프",
        },
        note: {
          en: "The PROOF stamp is your review mark. The tongue label is product text, so it stays.",
          "zh-CN": "PROOF 章是你自己的审稿标记。鞋舌上的商品文字会留下来。",
          ja: "PROOF の印は自分の校正マークです。タンの商品文字はそのまま残します。",
          ko: "PROOF 스탬프는 자신의 교정 표시입니다. 텅의 상품 글자는 남습니다.",
        },
        beforeSrc: "/ai-watermark-remover/sneaker-proof-before.webp",
        beforeAlt: "Cobalt high-top sneaker packshot with a red PROOF review stamp",
        afterSrc: "/ai-watermark-remover/sneaker-proof-after.webp",
        afterAlt: "The same sneaker packshot after the PROOF stamp was removed",
      },
      {
        title: {
          en: "Travel corner mark",
          "zh-CN": "旅行照片角标",
          ja: "旅写真のコーナーマーク",
          ko: "여행 사진 코너 마크",
        },
        note: {
          en: "Only when you added the corner logo and clock. Marks on someone else's photo are out of scope.",
          "zh-CN": "只去掉你自己加上的角标和时间。别人照片上的店标不在处理范围内。",
          ja: "自分で入れた角ロゴと時刻だけ。他人の写真にある店のロゴは対象外です。",
          ko: "직접 넣은 코너 로고와 시각만. 다른 사람 사진의 가게 로고는 대상에서 제외됩니다.",
        },
        beforeSrc: "/ai-watermark-remover/travel-stamp-before.webp",
        beforeAlt: "Night-market noodle bowl with a corner logo and timestamp",
        afterSrc: "/ai-watermark-remover/travel-stamp-after.webp",
        afterAlt: "The same night-market photo after the corner logo and timestamp were removed",
      },
      {
        title: {
          en: "Tiled PREVIEW overlay",
          "zh-CN": "PREVIEW 平铺字",
          ja: "PREVIEW のタイル",
          ko: "PREVIEW 타일",
        },
        note: {
          en: "Tiled PREVIEW is a draft export you made. A third party's rights notice is out of scope.",
          "zh-CN": "平铺的 PREVIEW 是你自己的草稿导出。第三方的权利声明不在处理范围内。",
          ja: "敷き詰められた PREVIEW は自分の下書き書き出しです。第三者の権利表示は対象外です。",
          ko: "깔린 PREVIEW는 직접 만든 초안 출력물입니다. 제삼자의 권리 표시는 대상에서 제외됩니다.",
        },
        beforeSrc: "/ai-watermark-remover/desk-preview-before.webp",
        beforeAlt: "Amber portable speaker on a sunlit desk under a tiled PREVIEW overlay",
        afterSrc: "/ai-watermark-remover/desk-preview-after.webp",
        afterAlt: "The same desk render after the tiled PREVIEW overlay was removed",
      },
    ],
  },
  "ai-image-upscaler": upscaleExampleSection,
};

const gallerySections: Record<string, RawGallerySection> = {
  "ai-character-sheet-generator": {
    title: {
      en: "Six sheets for six kinds of character work.",
      "zh-CN": "六张设定表，六种用途。",
      ja: "6枚の設定表、6つの用途。",
      ko: "여섯 장의 시트, 여섯 가지 용도.",
    },
    body: {
      en: "Published turnaround and reference layouts. This page makes one multi-view sheet from the character you upload.",
      "zh-CN": "已发布的转面和参考表版式。本页根据你上传的角色生成一张多视图设定表。",
      ja: "公開しているターンアラウンドと設定表の版です。このページは、アップロードしたキャラクターから多視点の設定表を1枚作ります。",
      ko: "공개된 캐릭터 턴어라운드와 레퍼런스 시트 레이아웃입니다. 이 페이지는 올린 캐릭터로 다각도 시트를 한 장 만듭니다.",
    },
    examples: [
      {
        src: "/character-sheet-examples/fantasy-ranger.webp",
        alt: {
          en: "Anime fantasy ranger turnaround sheet with front, side, and back views, action poses, equipment, expressions, and a palette",
          "zh-CN": "动漫奇幻游侠转面设定表，含正面、侧面、背面、动作姿势、装备、表情和配色",
          ja: "ファンタジーレンジャーのターンアラウンド設定表。正面、側面、背面、アクション、装備、表情、配色",
          ko: "판타지 레인저 턴어라운드 시트. 정면, 측면, 후면, 동작, 장비, 표정, 팔레트",
        },
        title: {
          en: "Anime turnaround",
          "zh-CN": "动漫转面",
          ja: "アニメのターンアラウンド",
          ko: "애니메이션 턴어라운드",
        },
        structure: {
          en: "Front, side, back, action poses, equipment",
          "zh-CN": "正面、侧面、背面、动作姿势、装备",
          ja: "正面、側面、背面、アクション、装備",
          ko: "정면, 측면, 후면, 동작, 장비",
        },
        note: {
          en: "One game character for illustration and animation reuse.",
          "zh-CN": "供插画和动画复用的同一个游戏角色。",
          ja: "イラストとアニメーションで再利用するゲームキャラクター用です。",
          ko: "일러스트와 애니메이션에서 재사용할 게임 캐릭터용입니다.",
        },
      },
      {
        src: "/character-sheet-examples/actor-continuity.webp",
        alt: {
          en: "Photoreal actor continuity sheet with a master portrait, profiles, expressions, wardrobe, and a color palette",
          "zh-CN": "真人演员连续性设定表，含主肖像、侧面、表情、服装和配色",
          ja: "実写俳優の連続性設定表。基準肖像、横顔、表情、衣装、配色",
          ko: "실사 배우 연속성 시트. 기준 초상, 측면, 표정, 의상, 팔레트",
        },
        title: {
          en: "Actor continuity",
          "zh-CN": "演员连续性",
          ja: "俳優の連続性",
          ko: "배우 연속성",
        },
        structure: {
          en: "Master portrait, profiles, expressions, wardrobe",
          "zh-CN": "主肖像、侧面、表情、服装",
          ja: "基準肖像、横顔、表情、衣装",
          ko: "기준 초상, 측면, 표정, 의상",
        },
        note: {
          en: "Keeps one performer's face and costume stable across shots.",
          "zh-CN": "让同一位演员的脸和服装在多个镜头里保持稳定。",
          ja: "複数ショットで同じ俳優の顔と衣装を揃えるための表です。",
          ko: "여러 샷에서 같은 배우의 얼굴과 의상을 고정하기 위한 시트입니다.",
        },
      },
      {
        src: "/character-sheet-examples/nonhuman-creature.webp",
        alt: {
          en: "Forest creature design sheet with orthographic views, movement studies, anatomy close-ups, scale, and a palette",
          "zh-CN": "森林生物设定表，含正交视图、运动、解剖特写、尺度和配色",
          ja: "森の生物の設定表。正投影、動き、体の細部、大きさ、配色",
          ko: "숲 생물 설정표. 정투상, 움직임, 신체 세부, 크기, 팔레트",
        },
        title: {
          en: "Creature anatomy",
          "zh-CN": "生物解剖",
          ja: "生物の体の構造",
          ko: "생물 해부",
        },
        structure: {
          en: "Orthographic views, gait, anatomy, scale",
          "zh-CN": "正交视图、步态、解剖、尺度",
          ja: "正投影、歩き方、体の構造、大きさ",
          ko: "정투상, 걸음, 신체 구조, 크기",
        },
        note: {
          en: "Built around anatomy and movement.",
          "zh-CN": "围绕解剖和运动。",
          ja: "体の構造と動きのための表です。",
          ko: "신체 구조와 움직임을 위한 시트입니다.",
        },
      },
      {
        src: "/character-sheet-examples/courier-robot.webp",
        alt: {
          en: "Courier robot model sheet with orthographic views, an exploded parts diagram, joint range, and material notes",
          "zh-CN": "快递机器人结构设定表，含正交视图、零件爆炸图、关节范围和材质",
          ja: "配達ロボットの構造設定表。正投影、部品分解図、関節の可動範囲、材質",
          ko: "배달 로봇 구조 시트. 정투상, 부품 분해도, 관절 범위, 재질",
        },
        title: {
          en: "Robot construction",
          "zh-CN": "机器人结构",
          ja: "ロボットの構造",
          ko: "로봇 구조",
        },
        structure: {
          en: "Orthographic views, exploded parts, joints",
          "zh-CN": "正交视图、零件爆炸图、关节",
          ja: "正投影、分解図、関節",
          ko: "정투상, 분해도, 관절",
        },
        note: {
          en: "Parts, joint range, and materials stay readable.",
          "zh-CN": "零件、活动范围和材质可以对照着看。",
          ja: "部品、可動域、材質を照合するための表です。",
          ko: "부품, 가동 범위, 재질을 맞춰 보는 시트입니다.",
        },
      },
      {
        src: "/character-sheet-examples/brand-mascot.webp",
        alt: {
          en: "Cloud-shaped tea mascot sheet with emotions, actions, a turnaround, an icon-size test, shape rules, and colors",
          "zh-CN": "云朵造型茶饮吉祥物规范表，含表情、动作、转面、小尺寸测试、造型规则和配色",
          ja: "雲型ティーマスコットの指針。表情、動作、ターンアラウンド、縮小テスト、形のルール、配色",
          ko: "구름 모양 차 마스코트 시트. 표정, 동작, 턴어라운드, 축소 테스트, 형태 규칙, 색",
        },
        title: {
          en: "Brand mascot",
          "zh-CN": "品牌吉祥物",
          ja: "ブランドマスコット",
          ko: "브랜드 마스코트",
        },
        structure: {
          en: "Emotions, actions, icon-size test, shape rules",
          "zh-CN": "表情、动作、小尺寸测试、造型规则",
          ja: "表情、動作、縮小テスト、形のルール",
          ko: "표정, 동작, 축소 테스트, 형태 규칙",
        },
        note: {
          en: "The silhouette still has to read at icon size.",
          "zh-CN": "缩小到图标尺寸后，轮廓仍要认得出来。",
          ja: "アイコンの大きさでも輪郭が判別できる必要があります。",
          ko: "아이콘 크기에서도 실루엣이 읽혀야 합니다.",
        },
      },
      {
        src: "/character-sheet-examples/pixel-raccoon.webp",
        alt: {
          en: "Pixel-art raccoon engineer sprite sheet with directions, a walk cycle, action frames, expressions, a scale test, and a palette",
          "zh-CN": "像素浣熊工程师帧表，含方向、行走循环、动作帧、表情、尺度测试和配色",
          ja: "ピクセルアートのアライグマ技師スプライトシート。方向、歩行ループ、アクションのコマ、表情、縮尺テスト、配色",
          ko: "픽셀 아트 너구리 엔지니어 스프라이트 시트. 방향, 걷기 주기, 동작 프레임, 표정, 크기 테스트, 팔레트",
        },
        title: {
          en: "Pixel sprite sheet",
          "zh-CN": "像素帧表",
          ja: "ピクセルスプライトシート",
          ko: "픽셀 스프라이트 시트",
        },
        structure: {
          en: "Directions, walk cycle, action frames",
          "zh-CN": "方向、行走循环、动作帧",
          ja: "方向、歩行ループ、アクションのコマ",
          ko: "방향, 걷기 주기, 동작 프레임",
        },
        note: {
          en: "Baselines and a short palette have to hold at game scale.",
          "zh-CN": "基线和有限配色在游戏尺寸下仍要清楚。",
          ja: "ゲームサイズでも基準線と限られた色数が読み取れる必要があります。",
          ko: "게임 크기에서도 기준선과 제한된 색이 읽혀야 합니다.",
        },
      },
    ],
  },
};

export function getToolPageExampleSection(
  slug: string,
  locale: MarketingLocale,
): ToolPageExampleSection | null {
  if (slug === "ai-age-filter") return getAgeFilterExamples(locale);
  if (slug === "bald-filter") return getBaldFilterExamples(locale);
  if (slug === "buzz-cut-filter") return getBuzzCutFilterExamples(locale);
  if (slug === "ai-hair-color-changer") return getHairColorExamples(locale);
  if (slug === "ai-product-photography") return getProductPhotographyExamples(locale);
  if (slug === "photo-restoration") return getPhotoRestorationExamples(locale);
  const section = sections[slug];
  if (!section) return null;

  return {
    afterLabel: localize(section.afterLabel, locale),
    backdropCheckerboard: section.backdropCheckerboard
      ? localize(section.backdropCheckerboard, locale)
      : undefined,
    backdropDark: section.backdropDark ? localize(section.backdropDark, locale) : undefined,
    backdropLabel: section.backdropLabel ? localize(section.backdropLabel, locale) : undefined,
    beforeLabel: localize(section.beforeLabel, locale),
    body: localize(section.body, locale),
    eyebrow: localize(section.eyebrow, locale),
    examples: section.examples.map((example) => ({
      ...example,
      afterAlt: localizeAlt(example.afterAlt, locale),
      beforeAlt: localizeAlt(example.beforeAlt, locale),
      note: localize(example.note, locale),
      title: localize(example.title, locale),
    })),
    title: localize(section.title, locale),
  } satisfies ToolPageExampleSection;
}

export function getToolPageGallerySection(slug: string, locale: MarketingLocale) {
  const section = gallerySections[slug];
  if (!section) return null;

  return {
    body: localize(section.body, locale),
    examples: section.examples.map((example) => ({
      ...example,
      alt: localize(example.alt, locale),
      note: localize(example.note, locale),
      structure: localize(example.structure, locale),
      title: localize(example.title, locale),
    })),
    title: localize(section.title, locale),
  } satisfies ToolPageGallerySection;
}

function localize(text: LocalizedText, locale: MarketingLocale) {
  return text[locale] ?? text.en;
}

function localizeAlt(text: string | LocalizedText, locale: MarketingLocale) {
  return typeof text === "string" ? text : localize(text, locale);
}
