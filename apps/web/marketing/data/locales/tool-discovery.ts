import type { MarketingLocale } from "../../lib/i18n";
import type { ToolCategory } from "../tool-categories";

type ToolDiscoveryCopy = {
  eyebrow: string;
  title: string;
  body: string;
  resultTitle: string;
  directoryTitle: string;
  directoryBody: string;
  seoTitle: string;
  seoDescription: string;
  recommended: string;
  all: string;
  browseAll: string;
  browseCategory: Record<ToolCategory, string>;
  local: string;
  ai: string;
  action: string;
  before: string;
};

export const toolDiscoveryCopy: Record<MarketingLocale, ToolDiscoveryCopy> = {
  en: {
    eyebrow: "Explore tools",
    title: "What would you like to do?",
    body: "Choose a task and start with a tool that fits your image.",
    resultTitle: "Get a result, then keep editing",
    directoryTitle: "All creative tools",
    directoryBody: "Find a tool for the image you want to edit, restyle, or design.",
    seoTitle: "Image Editing and Design Tools | Berryon",
    seoDescription:
      "Explore Berryon tools for editing images, restyling photos, and designing posters, with free local browser utilities and AI canvas workflows.",
    recommended: "Recommended",
    all: "All",
    browseAll: "View all tools",
    browseCategory: {
      edit: "View all image editing tools",
      style: "View all photo style tools",
      design: "View all design tools",
    },
    local: "Free in your browser",
    ai: "Uses credits",
    action: "Start using",
    before: "Original",
  },
  "zh-CN": {
    eyebrow: "探索工具",
    title: "你想做什么？",
    body: "按任务找到合适的工具，从手上的图片开始。",
    resultTitle: "得到结果，再继续编辑",
    directoryTitle: "全部创作工具",
    directoryBody: "无论是处理图片、转换画风还是制作设计，都能从这里开始。",
    seoTitle: "图片处理与设计工具 | Berryon",
    seoDescription:
      "浏览 Berryon 全套在线创作工具：包含浏览器本地免费的图片压缩、格式转换与裁剪，以及 AI 抠图、画风转换、海报设计与画布生成。",
    recommended: "推荐",
    all: "全部",
    browseAll: "查看全部工具",
    browseCategory: {
      edit: "查看全部图片处理工具",
      style: "查看全部照片画风工具",
      design: "查看全部设计工具",
    },
    local: "浏览器内免费使用",
    ai: "使用积分",
    action: "开始使用",
    before: "原图",
  },
  ja: {
    eyebrow: "ツールを探す",
    title: "何を作りたいですか？",
    body: "やりたいことから、画像に合うツールを選べます。",
    resultTitle: "仕上げた後も、編集を続ける",
    directoryTitle: "すべての制作ツール",
    directoryBody: "画像の編集、写真の画風変更、デザイン制作に使えるツールを探せます。",
    seoTitle: "画像編集・デザインツール | Berryon",
    seoDescription:
      "Berryon の制作ツール一覧。ブラウザ完結の無料画像圧縮・変換から、AI 背景透過、写真の画風変換、ポスターデザインまで用途別に探せます。",
    recommended: "おすすめ",
    all: "すべて",
    browseAll: "すべてのツールを見る",
    browseCategory: {
      edit: "画像編集ツールをすべて見る",
      style: "写真の画風変更ツールをすべて見る",
      design: "デザインツールをすべて見る",
    },
    local: "ブラウザー内で無料",
    ai: "クレジットを使用",
    action: "使ってみる",
    before: "元画像",
  },
  ko: {
    eyebrow: "도구 살펴보기",
    title: "무엇을 하고 싶으신가요?",
    body: "하려는 작업에 맞는 도구를 골라 이미지로 시작해 보세요.",
    resultTitle: "결과를 만들고, 이어서 편집하세요",
    directoryTitle: "모든 제작 도구",
    directoryBody: "이미지 편집, 사진 스타일 변경, 디자인 제작에 필요한 도구를 찾아보세요.",
    seoTitle: "이미지 편집 및 디자인 도구 | Berryon",
    seoDescription:
      "Berryon의 이미지 편집, 사진 스타일 변환, 디자인 도구를 한눈에 살펴보세요. 브라우저 무료 변환기부터 AI 배경 제거·포스터 제작까지 지원합니다.",
    recommended: "추천",
    all: "전체",
    browseAll: "모든 도구 보기",
    browseCategory: {
      edit: "이미지 편집 도구 모두 보기",
      style: "사진 스타일 도구 모두 보기",
      design: "디자인 도구 모두 보기",
    },
    local: "브라우저에서 무료",
    ai: "크레딧 사용",
    action: "사용하기",
    before: "원본",
  },
};
