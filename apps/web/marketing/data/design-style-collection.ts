import type { MarketingLocale } from "../lib/i18n";

export const designCollectionCopy = {
  en: {
    title: "Pick a style and apply it to your photo.",
    relatedTitle: "Try another style",
    body: "Turn your photos into character art, printed pixels, editorial posters or a dreamlike scene.",
    local: "Free · in your browser",
    ai: "AI · credits required",
    action: "Make this with your photo",
    all: "Explore all styles",
  },
  "zh-CN": {
    title: "找到喜欢的效果，做成你的作品。",
    relatedTitle: "试试其他风格",
    body: "把照片变成字符画、像素印刷、设计海报，或一个发光的梦境。",
    local: "免费 · 浏览器内制作",
    ai: "AI 生成 · 消耗积分",
    action: "用我的照片制作",
    all: "查看全部风格",
  },
  ja: {
    title: "好きな表現を、自分の作品に。",
    relatedTitle: "別のスタイルを試す",
    body: "写真から文字アート、ピクセル、ポスター、夢のような情景を作れます。",
    local: "無料 · ブラウザ内で作成",
    ai: "AI生成 · クレジットが必要",
    action: "自分の写真で作る",
    all: "すべてのスタイルを見る",
  },
  ko: {
    title: "마음에 드는 표현을 내 작품으로.",
    relatedTitle: "다른 스타일도 시도해 보세요",
    body: "사진으로 문자 아트, 픽셀, 디자인 포스터, 몽환적인 장면을 만들어보세요.",
    local: "무료 · 브라우저에서 제작",
    ai: "AI 생성 · 크레딧 필요",
    action: "내 사진으로 만들기",
    all: "모든 스타일 보기",
  },
} satisfies Record<MarketingLocale, Record<string, string>>;

export { designStyleCollection } from "./style-cards";
