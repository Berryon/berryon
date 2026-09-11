import { IMAGE_MODEL_LIST, VIDEO_MODEL_LIST } from "@repo/shared";
import type { MarketingLocale } from "../lib/i18n";
import { buildLaunchIntentUrl } from "../lib/launch-intent";

type NavigationItem = {
  label: string;
  href: string;
  localize?: boolean;
};

type MainNavigationItem = {
  label: string;
  href?: string;
  links?: readonly NavigationItem[];
  groups?: readonly NavigationGroup[];
};

type NavigationGroup = {
  title: string;
  links: readonly NavigationItem[];
};

// Use the same selectable model lists as the app so new models cannot be omitted.
const modelPageRoutes: Record<string, string> = {
  "gpt-image-2.5-flare": "/gpt-image-2-5",
  "gpt-image-2": "/gpt-image-2",
  "nano-banana-2": "/nano-banana-2",
  "seedance-2.0": "/seedance-2-0",
};
const modelGroupLabels = {
  en: ["Image models", "Video models"],
  "zh-CN": ["图片模型", "视频模型"],
  ja: ["画像モデル", "動画モデル"],
  ko: ["이미지 모델", "동영상 모델"],
} as const;

function modelLink(model: { id: string; name: string }): NavigationItem {
  const page = modelPageRoutes[model.id];
  return {
    label: model.name,
    href: page ?? buildLaunchIntentUrl({ modelId: model.id }),
    localize: Boolean(page),
  };
}

function modelGroups(locale: MarketingLocale): NavigationGroup[] {
  return [
    {
      title: modelGroupLabels[locale][0],
      links: [
        ...IMAGE_MODEL_LIST.map(modelLink),
        { label: "Seedream 5 Pro Layerize", href: "/seedream-5-pro-layerize" },
      ],
    },
    { title: modelGroupLabels[locale][1], links: VIDEO_MODEL_LIST.map(modelLink) },
  ];
}

export const mainNavigation = [
  {
    label: "Features",
    links: [
      { label: "Remix", href: "/#remix" },
      { label: "Expand Canvas", href: "/#expand-canvas" },
      { label: "Remove Background", href: "/#remove-background" },
      { label: "Image Upscale", href: "/#upscale" },
      { label: "Image Layering", href: "/image-layer-separator" },
    ],
  },
  {
    label: "Models",
    groups: modelGroups("en"),
  },
  {
    label: "Tools",
    groups: [
      {
        title: "AI generators",
        links: [
          { label: "Sketch to Image", href: "/sketch-to-image" },
          { label: "Logo Generator", href: "/ai-logo-generator" },
          { label: "Character Sheet Generator", href: "/ai-character-sheet-generator" },
          { label: "Photo Styles", href: "/styles" },
          { label: "Photo to Cartoon", href: "/photo-to-cartoon" },
          { label: "Photo to Anime", href: "/photo-to-anime" },
          { label: "AI Comic Filter", href: "/photo-to-comic" },
          { label: "AI Claymation Filter", href: "/ai-claymation-filter" },
          { label: "Vintage Poster Maker", href: "/ai-vintage-poster-maker" },
          { label: "Risograph Generator", href: "/ai-risograph-generator" },
          { label: "Cyanotype Generator", href: "/ai-cyanotype-generator" },
          { label: "Stipple Generator", href: "/ai-stipple-generator" },
          { label: "Cut Paper Collage Maker", href: "/cut-paper-collage-maker" },
          { label: "Clumsy Scribble Generator", href: "/clumsy-scribble-generator" },
          { label: "Watermark Remover", href: "/ai-watermark-remover" },
        ],
      },
      {
        title: "Free image utilities",
        links: [
          { label: "Free Image Tools", href: "/image-tools" },
          { label: "Batch Image Cropper", href: "/batch-image-cropper" },
          { label: "Image Converter", href: "/image-converter" },
          { label: "Image Compressor", href: "/image-compressor" },
        ],
      },
    ],
  },
  {
    label: "Resources",
    links: [
      { label: "Prompt Library", href: "/prompts" },
      { label: "Changelog", href: "/changelog" },
    ],
  },
  { label: "Pricing", href: "/pricing" },
] as const satisfies readonly MainNavigationItem[];

export const footerNavigation = [
  {
    title: "Product",
    links: [
      { label: "Open Berryon App", href: "/app" },
      { label: "Pricing", href: "/pricing" },
    ],
  },
  {
    title: "AI Creation & Editing",
    links: [
      { label: "Image Layer Separator", href: "/image-layer-separator" },
      { label: "Background Remover", href: "/ai-background-remover" },
      { label: "Watermark Remover", href: "/ai-watermark-remover" },
      { label: "Image Upscaler", href: "/ai-image-upscaler" },
      { label: "Sketch to Image", href: "/sketch-to-image" },
      { label: "Logo Generator", href: "/ai-logo-generator" },
      { label: "Character Sheet Generator", href: "/ai-character-sheet-generator" },
      { label: "Photo Styles", href: "/styles" },
      { label: "Photo to Cartoon", href: "/photo-to-cartoon" },
      { label: "Photo to Anime", href: "/photo-to-anime" },
      { label: "AI Comic Filter", href: "/photo-to-comic" },
      { label: "AI Claymation Filter", href: "/ai-claymation-filter" },
      { label: "Vintage Poster Maker", href: "/ai-vintage-poster-maker" },
      { label: "Risograph Generator", href: "/ai-risograph-generator" },
      { label: "Cyanotype Generator", href: "/ai-cyanotype-generator" },
      { label: "Stipple Generator", href: "/ai-stipple-generator" },
      { label: "Cut Paper Collage Maker", href: "/cut-paper-collage-maker" },
      { label: "Clumsy Scribble Generator", href: "/clumsy-scribble-generator" },
    ],
  },
  {
    title: "Image Utilities",
    links: [
      { label: "Free Image Tools", href: "/image-tools" },
      { label: "Batch Image Cropper", href: "/batch-image-cropper" },
      { label: "Image Converter", href: "/image-converter" },
      { label: "Image Compressor", href: "/image-compressor" },
    ],
  },
  {
    title: "Resources",
    links: [
      { label: "Prompt Library", href: "/prompts" },
      { label: "Changelog", href: "/changelog" },
    ],
  },
  {
    title: "Models",
    links: [
      { label: "Seedream 5 Pro Layerize", href: "/seedream-5-pro-layerize" },
      { label: "GPT Image 2.5", href: "/gpt-image-2-5" },
      { label: "GPT Image 2", href: "/gpt-image-2" },
      { label: "Nano Banana 2", href: "/nano-banana-2" },
      { label: "Seedance 2.0", href: "/seedance-2-0" },
    ],
  },
  {
    title: "Company",
    links: [
      { label: "Privacy Policy", href: "/privacy" },
      { label: "Terms of Service", href: "/terms" },
      { label: "Contact", href: "mailto:hello@berryon.art" },
    ],
  },
] as const satisfies readonly NavigationGroup[];

const zhMainNavigation = [
  {
    label: "功能",
    links: [
      { label: "Remix", href: "/#remix" },
      { label: "扩展画布", href: "/#expand-canvas" },
      { label: "移除背景", href: "/#remove-background" },
      { label: "图片放大", href: "/#upscale" },
      { label: "图片分层", href: "/image-layer-separator" },
    ],
  },
  {
    label: "模型",
    groups: modelGroups("zh-CN"),
  },
  {
    label: "工具",
    groups: [
      {
        title: "AI 生成器",
        links: [
          { label: "草图生成图片", href: "/sketch-to-image" },
          { label: "Logo 生成器", href: "/ai-logo-generator" },
          { label: "角色设定表生成器", href: "/ai-character-sheet-generator" },
          { label: "照片风格集合", href: "/styles" },
          { label: "照片转卡通", href: "/photo-to-cartoon" },
          { label: "照片转动漫", href: "/photo-to-anime" },
          { label: "AI 漫画滤镜", href: "/photo-to-comic" },
          { label: "AI 黏土动画滤镜", href: "/ai-claymation-filter" },
          { label: "复古海报生成器", href: "/ai-vintage-poster-maker" },
          { label: "孔版印刷 / Risograph 生成器", href: "/ai-risograph-generator" },
          { label: "蓝晒生成器", href: "/ai-cyanotype-generator" },
          { label: "点绘生成器", href: "/ai-stipple-generator" },
          { label: "极简解构拼贴生成器", href: "/cut-paper-collage-maker" },
          { label: "笨拙涂鸦生成器", href: "/clumsy-scribble-generator" },
          { label: "水印移除", href: "/ai-watermark-remover" },
        ],
      },
      {
        title: "免费图片小工具",
        links: [
          { label: "免费图片工具", href: "/image-tools" },
          { label: "批量图片裁切", href: "/batch-image-cropper" },
          { label: "图片格式转换", href: "/image-converter" },
          { label: "图片压缩", href: "/image-compressor" },
        ],
      },
    ],
  },
  {
    label: "资源",
    links: [
      { label: "提示词库", href: "/prompts" },
      { label: "更新日志", href: "/changelog" },
    ],
  },
  { label: "价格", href: "/pricing" },
] as const satisfies readonly MainNavigationItem[];

const zhFooterNavigation = [
  {
    title: "产品",
    links: [
      { label: "打开 Berryon 应用", href: "/app" },
      { label: "价格", href: "/pricing" },
    ],
  },
  {
    title: "AI 创作与编辑",
    links: [
      { label: "图层分离", href: "/image-layer-separator" },
      { label: "背景移除器", href: "/ai-background-remover" },
      { label: "水印移除器", href: "/ai-watermark-remover" },
      { label: "图片放大器", href: "/ai-image-upscaler" },
      { label: "草图生成图片", href: "/sketch-to-image" },
      { label: "Logo 生成器", href: "/ai-logo-generator" },
      { label: "角色设定表生成器", href: "/ai-character-sheet-generator" },
      { label: "照片风格集合", href: "/styles" },
      { label: "照片转卡通", href: "/photo-to-cartoon" },
      { label: "照片转动漫", href: "/photo-to-anime" },
      { label: "AI 漫画滤镜", href: "/photo-to-comic" },
      { label: "AI 黏土动画滤镜", href: "/ai-claymation-filter" },
      { label: "复古海报生成器", href: "/ai-vintage-poster-maker" },
      { label: "孔版印刷 / Risograph 生成器", href: "/ai-risograph-generator" },
      { label: "蓝晒生成器", href: "/ai-cyanotype-generator" },
      { label: "点绘生成器", href: "/ai-stipple-generator" },
      { label: "极简解构拼贴生成器", href: "/cut-paper-collage-maker" },
      { label: "笨拙涂鸦生成器", href: "/clumsy-scribble-generator" },
    ],
  },
  {
    title: "基础图片工具",
    links: [
      { label: "免费图片工具", href: "/image-tools" },
      { label: "批量图片裁切", href: "/batch-image-cropper" },
      { label: "图片格式转换", href: "/image-converter" },
      { label: "图片压缩", href: "/image-compressor" },
    ],
  },
  {
    title: "资源",
    links: [
      { label: "提示词库", href: "/prompts" },
      { label: "更新日志", href: "/changelog" },
    ],
  },
  {
    title: "模型",
    links: [
      { label: "Seedream 5 Pro Layerize", href: "/seedream-5-pro-layerize" },
      { label: "GPT Image 2.5", href: "/gpt-image-2-5" },
      { label: "GPT Image 2", href: "/gpt-image-2" },
      { label: "Nano Banana 2", href: "/nano-banana-2" },
      { label: "Seedance 2.0", href: "/seedance-2-0" },
    ],
  },
  {
    title: "公司",
    links: [
      { label: "隐私政策", href: "/privacy" },
      { label: "服务条款", href: "/terms" },
      { label: "联系", href: "mailto:hello@berryon.art" },
    ],
  },
] as const satisfies readonly NavigationGroup[];

const jaMainNavigation = [
  {
    label: "機能",
    links: [
      { label: "Remix", href: "/#remix" },
      { label: "キャンバス拡張", href: "/#expand-canvas" },
      { label: "背景削除", href: "/#remove-background" },
      { label: "画像アップスケール", href: "/#upscale" },
      { label: "画像レイヤー分離", href: "/image-layer-separator" },
    ],
  },
  {
    label: "モデル",
    groups: modelGroups("ja"),
  },
  {
    label: "ツール",
    groups: [
      {
        title: "AI ジェネレーター",
        links: [
          { label: "ロゴ生成", href: "/ai-logo-generator" },
          { label: "スケッチから画像生成", href: "/sketch-to-image" },
          { label: "キャラクター設定表生成", href: "/ai-character-sheet-generator" },
          { label: "写真スタイル集", href: "/styles" },
          { label: "写真をカートゥーン化", href: "/photo-to-cartoon" },
          { label: "写真をアニメ化", href: "/photo-to-anime" },
          { label: "AIコミックフィルター", href: "/photo-to-comic" },
          { label: "AIクレイアニメフィルター", href: "/ai-claymation-filter" },
          { label: "ヴィンテージポスター", href: "/ai-vintage-poster-maker" },
          { label: "リソグラフジェネレーター", href: "/ai-risograph-generator" },
          { label: "サイアノタイプジェネレーター", href: "/ai-cyanotype-generator" },
          { label: "スティップルジェネレーター", href: "/ai-stipple-generator" },
          { label: "切り絵コラージュ", href: "/cut-paper-collage-maker" },
          { label: "Clumsy Scribble 画像生成", href: "/clumsy-scribble-generator" },
          { label: "ウォーターマーク削除", href: "/ai-watermark-remover" },
        ],
      },
      {
        title: "無料画像ユーティリティ",
        links: [
          { label: "無料画像ツール", href: "/image-tools" },
          { label: "一括画像クロップ", href: "/batch-image-cropper" },
          { label: "画像変換", href: "/image-converter" },
          { label: "画像圧縮", href: "/image-compressor" },
        ],
      },
    ],
  },
  {
    label: "リソース",
    links: [
      { label: "プロンプトライブラリ", href: "/prompts" },
      { label: "更新情報", href: "/changelog" },
    ],
  },
  { label: "料金", href: "/pricing" },
] as const satisfies readonly MainNavigationItem[];

const jaFooterNavigation = [
  {
    title: "プロダクト",
    links: [
      { label: "Berryon アプリを開く", href: "/app" },
      { label: "料金", href: "/pricing" },
    ],
  },
  {
    title: "AI 生成・編集",
    links: [
      { label: "画像レイヤー分離", href: "/image-layer-separator" },
      { label: "背景削除", href: "/ai-background-remover" },
      { label: "ウォーターマーク削除", href: "/ai-watermark-remover" },
      { label: "画像アップスケーラー", href: "/ai-image-upscaler" },
      { label: "ロゴ生成", href: "/ai-logo-generator" },
      { label: "スケッチから画像生成", href: "/sketch-to-image" },
      { label: "キャラクター設定表生成", href: "/ai-character-sheet-generator" },
      { label: "写真スタイル集", href: "/styles" },
      { label: "写真をカートゥーン化", href: "/photo-to-cartoon" },
      { label: "写真をアニメ化", href: "/photo-to-anime" },
      { label: "AIコミックフィルター", href: "/photo-to-comic" },
      { label: "AIクレイアニメフィルター", href: "/ai-claymation-filter" },
      { label: "ヴィンテージポスター", href: "/ai-vintage-poster-maker" },
      { label: "リソグラフジェネレーター", href: "/ai-risograph-generator" },
      { label: "サイアノタイプジェネレーター", href: "/ai-cyanotype-generator" },
      { label: "スティップルジェネレーター", href: "/ai-stipple-generator" },
      { label: "切り絵コラージュ", href: "/cut-paper-collage-maker" },
      { label: "Clumsy Scribble 画像生成", href: "/clumsy-scribble-generator" },
    ],
  },
  {
    title: "基本画像ツール",
    links: [
      { label: "無料画像ツール", href: "/image-tools" },
      { label: "一括画像クロップ", href: "/batch-image-cropper" },
      { label: "画像変換", href: "/image-converter" },
      { label: "画像圧縮", href: "/image-compressor" },
    ],
  },
  {
    title: "リソース",
    links: [
      { label: "プロンプトライブラリ", href: "/prompts" },
      { label: "更新情報", href: "/changelog" },
    ],
  },
  {
    title: "モデル",
    links: [
      { label: "Seedream 5 Pro Layerize", href: "/seedream-5-pro-layerize" },
      { label: "GPT Image 2.5", href: "/gpt-image-2-5" },
      { label: "GPT Image 2", href: "/gpt-image-2" },
      { label: "Nano Banana 2", href: "/nano-banana-2" },
      { label: "Seedance 2.0", href: "/seedance-2-0" },
    ],
  },
  {
    title: "会社",
    links: [
      { label: "プライバシーポリシー", href: "/privacy" },
      { label: "利用規約", href: "/terms" },
      { label: "お問い合わせ", href: "mailto:hello@berryon.art" },
    ],
  },
] as const satisfies readonly NavigationGroup[];

const koMainNavigation = [
  {
    label: "기능",
    links: [
      { label: "Remix", href: "/#remix" },
      { label: "캔버스 확장", href: "/#expand-canvas" },
      { label: "배경 제거", href: "/#remove-background" },
      { label: "이미지 업스케일", href: "/#upscale" },
      { label: "이미지 레이어 분리", href: "/image-layer-separator" },
    ],
  },
  {
    label: "모델",
    groups: modelGroups("ko"),
  },
  {
    label: "도구",
    groups: [
      {
        title: "AI 생성기",
        links: [
          { label: "스케치 이미지 생성", href: "/sketch-to-image" },
          { label: "로고 생성기", href: "/ai-logo-generator" },
          { label: "캐릭터 시트 생성기", href: "/ai-character-sheet-generator" },
          { label: "사진 스타일 모음", href: "/styles" },
          { label: "사진을 카툰으로", href: "/photo-to-cartoon" },
          { label: "사진을 애니메이션으로", href: "/photo-to-anime" },
          { label: "AI 코믹 필터", href: "/photo-to-comic" },
          { label: "AI 클레이메이션 필터", href: "/ai-claymation-filter" },
          { label: "빈티지 포스터 메이커", href: "/ai-vintage-poster-maker" },
          { label: "리소그래프 생성기", href: "/ai-risograph-generator" },
          { label: "시아노타입 생성기", href: "/ai-cyanotype-generator" },
          { label: "스티플 생성기", href: "/ai-stipple-generator" },
          { label: "컷 페이퍼 콜라주", href: "/cut-paper-collage-maker" },
          { label: "Clumsy Scribble 이미지 생성기", href: "/clumsy-scribble-generator" },
          { label: "워터마크 제거", href: "/ai-watermark-remover" },
        ],
      },
      {
        title: "무료 이미지 유틸리티",
        links: [
          { label: "무료 이미지 도구", href: "/image-tools" },
          { label: "일괄 이미지 자르기", href: "/batch-image-cropper" },
          { label: "이미지 변환기", href: "/image-converter" },
          { label: "이미지 압축기", href: "/image-compressor" },
        ],
      },
    ],
  },
  {
    label: "리소스",
    links: [
      { label: "프롬프트 라이브러리", href: "/prompts" },
      { label: "업데이트", href: "/changelog" },
    ],
  },
  { label: "가격", href: "/pricing" },
] as const satisfies readonly MainNavigationItem[];

const koFooterNavigation = [
  {
    title: "제품",
    links: [
      { label: "Berryon 앱 열기", href: "/app" },
      { label: "가격", href: "/pricing" },
    ],
  },
  {
    title: "AI 생성 및 편집",
    links: [
      { label: "이미지 레이어 분리", href: "/image-layer-separator" },
      { label: "배경 제거기", href: "/ai-background-remover" },
      { label: "워터마크 제거기", href: "/ai-watermark-remover" },
      { label: "이미지 업스케일러", href: "/ai-image-upscaler" },
      { label: "스케치 이미지 생성", href: "/sketch-to-image" },
      { label: "로고 생성기", href: "/ai-logo-generator" },
      { label: "캐릭터 시트 생성기", href: "/ai-character-sheet-generator" },
      { label: "사진 스타일 모음", href: "/styles" },
      { label: "사진을 카툰으로", href: "/photo-to-cartoon" },
      { label: "사진을 애니메이션으로", href: "/photo-to-anime" },
      { label: "AI 코믹 필터", href: "/photo-to-comic" },
      { label: "AI 클레이메이션 필터", href: "/ai-claymation-filter" },
      { label: "빈티지 포스터 메이커", href: "/ai-vintage-poster-maker" },
      { label: "리소그래프 생성기", href: "/ai-risograph-generator" },
      { label: "시아노타입 생성기", href: "/ai-cyanotype-generator" },
      { label: "스티플 생성기", href: "/ai-stipple-generator" },
      { label: "컷 페이퍼 콜라주", href: "/cut-paper-collage-maker" },
      { label: "Clumsy Scribble 이미지 생성기", href: "/clumsy-scribble-generator" },
    ],
  },
  {
    title: "기본 이미지 도구",
    links: [
      { label: "무료 이미지 도구", href: "/image-tools" },
      { label: "일괄 이미지 자르기", href: "/batch-image-cropper" },
      { label: "이미지 변환기", href: "/image-converter" },
      { label: "이미지 압축기", href: "/image-compressor" },
    ],
  },
  {
    title: "리소스",
    links: [
      { label: "프롬프트 라이브러리", href: "/prompts" },
      { label: "업데이트", href: "/changelog" },
    ],
  },
  {
    title: "모델",
    links: [
      { label: "Seedream 5 Pro Layerize", href: "/seedream-5-pro-layerize" },
      { label: "GPT Image 2.5", href: "/gpt-image-2-5" },
      { label: "GPT Image 2", href: "/gpt-image-2" },
      { label: "Nano Banana 2", href: "/nano-banana-2" },
      { label: "Seedance 2.0", href: "/seedance-2-0" },
    ],
  },
  {
    title: "회사",
    links: [
      { label: "개인정보 처리방침", href: "/privacy" },
      { label: "서비스 약관", href: "/terms" },
      { label: "문의", href: "mailto:hello@berryon.art" },
    ],
  },
] as const satisfies readonly NavigationGroup[];

export function getMainNavigation(locale: MarketingLocale) {
  if (locale === "zh-CN") {
    return zhMainNavigation;
  }

  if (locale === "ja") {
    return jaMainNavigation;
  }

  if (locale === "ko") {
    return koMainNavigation;
  }

  return mainNavigation;
}

export function getFooterNavigation(locale: MarketingLocale) {
  if (locale === "zh-CN") {
    return zhFooterNavigation;
  }

  if (locale === "ja") {
    return jaFooterNavigation;
  }

  if (locale === "ko") {
    return koFooterNavigation;
  }

  return footerNavigation;
}
