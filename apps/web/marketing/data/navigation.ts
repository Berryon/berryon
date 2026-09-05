import type { MarketingLocale } from "../lib/i18n";

type NavigationItem = {
  label: string;
  href: string;
  localize?: boolean;
};

type MainNavigationItem = {
  label: string;
  href?: string;
  links?: readonly NavigationItem[];
};

type NavigationGroup = {
  title: string;
  links: readonly NavigationItem[];
};

export const mainNavigation = [
  {
    label: "Models",
    links: [
      { label: "Seedream 5 Pro Layerize", href: "/seedream-5-pro-layerize" },
      { label: "GPT Image 2", href: "/gpt-image-2" },
      { label: "Nano Banana 2", href: "/nano-banana-2" },
      { label: "Seedance 2.0", href: "/seedance-2-0" },
    ],
  },
  {
    label: "Tools",
    links: [
      { label: "Image Layer Separator", href: "/image-layer-separator" },
      { label: "Background Remover", href: "/ai-background-remover" },
      { label: "Watermark Remover", href: "/ai-watermark-remover" },
      { label: "Image Upscaler", href: "/ai-image-upscaler" },
      { label: "Logo Generator", href: "/ai-logo-generator" },
      { label: "Character Sheet Generator", href: "/ai-character-sheet-generator" },
      { label: "Photo to Cartoon", href: "/photo-to-cartoon" },
      { label: "Cut Paper Collage Maker", href: "/cut-paper-collage-maker" },
      { label: "Clumsy Scribble Generator", href: "/clumsy-scribble-generator" },
      { label: "Free Image Tools", href: "/image-tools" },
      { label: "Batch Image Cropper", href: "/batch-image-cropper" },
      { label: "Image Converter", href: "/image-converter" },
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
    title: "Tools",
    links: [
      { label: "Image Layer Separator", href: "/image-layer-separator" },
      { label: "Background Remover", href: "/ai-background-remover" },
      { label: "Watermark Remover", href: "/ai-watermark-remover" },
      { label: "Image Upscaler", href: "/ai-image-upscaler" },
      { label: "Logo Generator", href: "/ai-logo-generator" },
      { label: "Character Sheet Generator", href: "/ai-character-sheet-generator" },
      { label: "Photo to Cartoon", href: "/photo-to-cartoon" },
      { label: "Cut Paper Collage Maker", href: "/cut-paper-collage-maker" },
      { label: "Clumsy Scribble Generator", href: "/clumsy-scribble-generator" },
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
    label: "模型",
    links: [
      { label: "Seedream 5 Pro Layerize", href: "/seedream-5-pro-layerize" },
      { label: "GPT Image 2", href: "/gpt-image-2" },
      { label: "Nano Banana 2", href: "/nano-banana-2" },
      { label: "Seedance 2.0", href: "/seedance-2-0" },
    ],
  },
  {
    label: "工具",
    links: [
      { label: "图层分离", href: "/image-layer-separator" },
      { label: "背景移除", href: "/ai-background-remover" },
      { label: "水印移除", href: "/ai-watermark-remover" },
      { label: "图片放大", href: "/ai-image-upscaler" },
      { label: "Logo 生成器", href: "/ai-logo-generator" },
      { label: "角色设定表生成器", href: "/ai-character-sheet-generator" },
      { label: "照片转卡通", href: "/photo-to-cartoon" },
      { label: "极简解构拼贴生成器", href: "/cut-paper-collage-maker" },
      { label: "笨拙涂鸦生成器", href: "/clumsy-scribble-generator" },
      { label: "免费图片工具", href: "/image-tools" },
      { label: "批量图片裁切", href: "/batch-image-cropper" },
      { label: "图片格式转换", href: "/image-converter" },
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
    title: "工具",
    links: [
      { label: "图层分离", href: "/image-layer-separator" },
      { label: "背景移除器", href: "/ai-background-remover" },
      { label: "水印移除器", href: "/ai-watermark-remover" },
      { label: "图片放大器", href: "/ai-image-upscaler" },
      { label: "Logo 生成器", href: "/ai-logo-generator" },
      { label: "角色设定表生成器", href: "/ai-character-sheet-generator" },
      { label: "照片转卡通", href: "/photo-to-cartoon" },
      { label: "极简解构拼贴生成器", href: "/cut-paper-collage-maker" },
      { label: "笨拙涂鸦生成器", href: "/clumsy-scribble-generator" },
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
    label: "モデル",
    links: [
      { label: "Seedream 5 Pro Layerize", href: "/seedream-5-pro-layerize" },
      { label: "GPT Image 2", href: "/gpt-image-2" },
      { label: "Nano Banana 2", href: "/nano-banana-2" },
      { label: "Seedance 2.0", href: "/seedance-2-0" },
    ],
  },
  {
    label: "ツール",
    links: [
      { label: "画像レイヤー分離", href: "/image-layer-separator" },
      { label: "背景削除", href: "/ai-background-remover" },
      { label: "ウォーターマーク削除", href: "/ai-watermark-remover" },
      { label: "画像アップスケール", href: "/ai-image-upscaler" },
      { label: "ロゴ生成", href: "/ai-logo-generator" },
      { label: "キャラクター設定表生成", href: "/ai-character-sheet-generator" },
      { label: "写真をカートゥーン化", href: "/photo-to-cartoon" },
      { label: "切り絵コラージュ", href: "/cut-paper-collage-maker" },
      { label: "Clumsy Scribble 画像生成", href: "/clumsy-scribble-generator" },
      { label: "無料画像ツール", href: "/image-tools" },
      { label: "一括画像クロップ", href: "/batch-image-cropper" },
      { label: "画像変換", href: "/image-converter" },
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
    title: "ツール",
    links: [
      { label: "画像レイヤー分離", href: "/image-layer-separator" },
      { label: "背景削除", href: "/ai-background-remover" },
      { label: "ウォーターマーク削除", href: "/ai-watermark-remover" },
      { label: "画像アップスケーラー", href: "/ai-image-upscaler" },
      { label: "ロゴ生成", href: "/ai-logo-generator" },
      { label: "キャラクター設定表生成", href: "/ai-character-sheet-generator" },
      { label: "写真をカートゥーン化", href: "/photo-to-cartoon" },
      { label: "切り絵コラージュ", href: "/cut-paper-collage-maker" },
      { label: "Clumsy Scribble 画像生成", href: "/clumsy-scribble-generator" },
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
    label: "모델",
    links: [
      { label: "Seedream 5 Pro Layerize", href: "/seedream-5-pro-layerize" },
      { label: "GPT Image 2", href: "/gpt-image-2" },
      { label: "Nano Banana 2", href: "/nano-banana-2" },
      { label: "Seedance 2.0", href: "/seedance-2-0" },
    ],
  },
  {
    label: "도구",
    links: [
      { label: "이미지 레이어 분리", href: "/image-layer-separator" },
      { label: "배경 제거", href: "/ai-background-remover" },
      { label: "워터마크 제거", href: "/ai-watermark-remover" },
      { label: "이미지 업스케일", href: "/ai-image-upscaler" },
      { label: "로고 생성기", href: "/ai-logo-generator" },
      { label: "캐릭터 시트 생성기", href: "/ai-character-sheet-generator" },
      { label: "사진을 카툰으로", href: "/photo-to-cartoon" },
      { label: "컷 페이퍼 콜라주", href: "/cut-paper-collage-maker" },
      { label: "Clumsy Scribble 이미지 생성기", href: "/clumsy-scribble-generator" },
      { label: "무료 이미지 도구", href: "/image-tools" },
      { label: "일괄 이미지 자르기", href: "/batch-image-cropper" },
      { label: "이미지 변환기", href: "/image-converter" },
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
    title: "도구",
    links: [
      { label: "이미지 레이어 분리", href: "/image-layer-separator" },
      { label: "배경 제거기", href: "/ai-background-remover" },
      { label: "워터마크 제거기", href: "/ai-watermark-remover" },
      { label: "이미지 업스케일러", href: "/ai-image-upscaler" },
      { label: "로고 생성기", href: "/ai-logo-generator" },
      { label: "캐릭터 시트 생성기", href: "/ai-character-sheet-generator" },
      { label: "사진을 카툰으로", href: "/photo-to-cartoon" },
      { label: "컷 페이퍼 콜라주", href: "/cut-paper-collage-maker" },
      { label: "Clumsy Scribble 이미지 생성기", href: "/clumsy-scribble-generator" },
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
