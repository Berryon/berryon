import { IMAGE_MODEL_LIST, VIDEO_MODEL_LIST } from "@repo/shared";
import type { MarketingLocale } from "../lib/i18n";
import { navigationCopy } from "./locales/navigation";
import { modelFamilyNames, modelPageRoutes } from "./model-routes";
import { posterStyles } from "./poster-styles";
import { getToolCategory, TOOL_CATEGORIES, toolCategoryCopy } from "./tool-categories";

type NavigationItem = {
  label: string;
  href: string;
  localize?: boolean;
  badge?: string;
};

export type MainNavigationItem = {
  label: string;
  href?: string;
  links?: readonly NavigationItem[];
  groups?: readonly NavigationGroup[];
};

type NavigationGroup = {
  title: string;
  links: readonly NavigationItem[];
};

const modelGroupLabels = {
  en: ["Image models", "Video models"],
  "zh-CN": ["图片模型", "视频模型"],
  ja: ["画像モデル", "動画モデル"],
  ko: ["이미지 모델", "동영상 모델"],
} as const;

const soraAlternativeNavLabel: Record<MarketingLocale, string> = {
  en: "Sora alternatives",
  "zh-CN": "Sora 替代",
  ja: "Sora alternatives",
  ko: "Sora alternatives",
};

const videoIntentNavLabel: Record<
  MarketingLocale,
  { generator: string; film: string; trailer: string }
> = {
  en: {
    generator: "AI video generator",
    film: "AI film shots",
    trailer: "Trailer beats",
  },
  "zh-CN": {
    generator: "AI 视频生成器",
    film: "电影感镜头",
    trailer: "预告片节拍",
  },
  ja: {
    generator: "AI video generator",
    film: "AI film shots",
    trailer: "Trailer beats",
  },
  ko: {
    generator: "AI video generator",
    film: "AI film shots",
    trailer: "Trailer beats",
  },
};

function modelLinks(
  models: readonly { id: string; name: string }[],
  locale: MarketingLocale = "en",
): NavigationItem[] {
  return models
    .filter((model) => Boolean(modelPageRoutes[model.id]))
    .map((model) => {
      const href = modelPageRoutes[model.id];
      return {
        label:
          href === "/kling-image-4-0-long-image" && locale === "zh-CN"
            ? "可灵图像 4.0 长图"
            : (modelFamilyNames[href] ?? model.name),
        href,
        localize:
          href === "/kling-image-4-0-long-image"
            ? locale === "en" || locale === "zh-CN"
            : href !== "/seedance-2-5" || locale === "en" || locale === "zh-CN",
      };
    })
    .filter((link, index, links) => links.findIndex(({ href }) => href === link.href) === index);
}

function modelGroups(locale: MarketingLocale): NavigationGroup[] {
  return [
    {
      title: modelGroupLabels[locale][0],
      links: [
        { label: "Seedream 5 Pro Layerize", href: "/seedream-5-pro-layerize" },
        { label: "Bria AD Delayer", href: "/bria-ad-delayer" },
        ...modelLinks(IMAGE_MODEL_LIST, locale),
      ],
    },
    {
      title: modelGroupLabels[locale][1],
      links: [
        {
          label: soraAlternativeNavLabel[locale],
          href: "/sora-alternative",
          localize: locale === "en" || locale === "zh-CN",
        },
        {
          label: videoIntentNavLabel[locale].generator,
          href: "/ai-video-generator",
          localize: locale === "en" || locale === "zh-CN",
        },
        {
          label: videoIntentNavLabel[locale].film,
          href: "/ai-film-generator",
          localize: locale === "en" || locale === "zh-CN",
        },
        {
          label: videoIntentNavLabel[locale].trailer,
          href: "/ai-movie-trailer-generator",
          localize: locale === "en" || locale === "zh-CN",
        },
        { label: "Grok Imagine Video", href: "/grok-imagine-video" },
        { label: "Kling 4.0", href: "/kling-4-0" },
        { label: "MiniMax H3", href: "/minimax-h3" },
        ...modelLinks(VIDEO_MODEL_LIST, locale).filter(
          (link) => link.href !== "/grok-imagine-video" && link.href !== "/minimax-h3",
        ),
      ],
    },
  ];
}

const toolLinkData = [
  [
    "/image-to-image",
    "Image to Image AI",
    "AI 图生图合集",
    "画像から画像 AI",
    "이미지 투 이미지 AI",
    true,
    "New",
  ],
  [
    "/ai-product-photography",
    "AI Product Photography",
    "AI 商品摄影",
    "AI 商品写真",
    "AI 상품 사진",
    true,
    "New",
  ],
  [
    "/photo-restoration",
    "AI Photo Restoration",
    "AI 老照片修复",
    "AI 写真修復",
    "AI 사진 복원",
    true,
    "New",
  ],
  [
    "/image-to-prompt",
    "Image to Prompt",
    "图片转提示词",
    "画像からプロンプト",
    "이미지 프롬프트 변환",
    true,
    null,
  ],
  [
    "/ai-watermark-remover",
    "Watermark Remover",
    "水印移除",
    "ウォーターマーク削除",
    "워터마크 제거",
    true,
    null,
  ],
  [
    "/image-tools",
    "Free Image Tools",
    "免费图片工具",
    "無料画像ツール",
    "무료 이미지 도구",
    true,
    null,
  ],
  [
    "/batch-image-cropper",
    "Batch Image Cropper",
    "批量图片裁切",
    "一括画像クロップ",
    "일괄 이미지 자르기",
    true,
    null,
  ],
  ["/image-converter", "Image Converter", "图片格式转换", "画像変換", "이미지 변환기", true, null],
  ["/image-compressor", "Image Compressor", "图片压缩", "画像圧縮", "이미지 압축기", true, null],
  [
    "/image-layer-separator",
    "Image Layer Separator",
    "图层分离",
    "画像レイヤー分離",
    "이미지 레이어 분리",
    true,
    null,
  ],
  [
    "/ai-background-remover",
    "Background Remover",
    "背景移除器",
    "背景削除",
    "배경 제거기",
    true,
    null,
  ],
  [
    "/ai-image-upscaler",
    "HD Restore",
    "图片高清修复",
    "画像高画質化",
    "이미지 고화질 복원",
    true,
    null,
  ],
  [
    "/normal-map-generator",
    "Normal Map Generator",
    "法线贴图生成器",
    "ノーマルマップジェネレーター",
    "노멀 맵 생성기",
    true,
    null,
  ],
  [
    "/remove-exif-metadata",
    "Remove EXIF Metadata",
    "移除 EXIF 信息",
    "EXIF情報を削除",
    "EXIF 정보 제거",
    true,
    null,
  ],
  ["/rotate-image", "Rotate Image", "旋转图片", "画像を回転", "이미지 회전", true, null],
  [
    "/image-color-picker",
    "Image Color Picker",
    "图片取色器",
    "画像の色を抽出",
    "이미지 색상 추출",
    true,
    null,
  ],
  ["/split-image", "Split Image", "拆分图片", "画像を分割", "이미지 분할", true, null],
  [
    "/before-after-image-maker",
    "Before & After Image Maker",
    "前后对比图制作器",
    "ビフォーアフター画像作成",
    "비포 애프터 이미지 만들기",
    true,
    null,
  ],
  [
    "/image-resizer",
    "Image Resizer",
    "调整图片尺寸",
    "画像サイズ変更",
    "이미지 크기 조정",
    false,
    null,
  ],
  ["/webp-to-png", "WebP to PNG", "WebP 转 PNG", "WebPからPNG", "WebP를 PNG로", false, null],
  ["/webp-to-jpg", "WebP to JPG", "WebP 转 JPG", "WebPからJPG", "WebP를 JPG로", false, null],
  ["/png-to-webp", "PNG to WebP", "PNG 转 WebP", "PNGからWebP", "PNG를 WebP로", false, null],
  ["/jpg-to-png", "JPG to PNG", "JPG 转 PNG", "JPGからPNG", "JPG를 PNG로", false, null],
  [
    "/styles",
    "Explore all styles",
    "查看全部风格",
    "すべてのスタイルを見る",
    "모든 스타일 보기",
    true,
    null,
  ],
  [
    "/ascii-art-generator",
    "ASCII character art",
    "ASCII 字符艺术",
    "ASCII文字アート",
    "ASCII 문자 아트",
    true,
    null,
  ],
  [
    "/image-dithering",
    "Pixel dithering",
    "像素抖动",
    "ピクセルディザリング",
    "픽셀 디더링",
    true,
    null,
  ],
  [
    "/ai-dreamcore-generator",
    "Sparkle dreamcore",
    "发光梦核",
    "スパークル・ドリームコア",
    "스파클 드림코어",
    true,
    null,
  ],
  [
    "/ai-fauvism-generator",
    "Fauvist color",
    "新野兽派色彩",
    "フォーヴィスムの色彩",
    "야수파 색채",
    true,
    null,
  ],
  [
    "/ai-christmas-photo",
    "Christmas portrait",
    "圣诞肖像",
    "クリスマス肖像",
    "크리스마스 초상",
    true,
    null,
  ],
  [
    "/ai-candy-cane-photo",
    "Candy cane portrait",
    "糖果棍写真",
    "キャンディケイン写真",
    "캔디케인 화보",
    true,
    null,
  ],
  [
    "/clumsy-scribble-generator",
    "Clumsy Scribble Generator",
    "笨拙涂鸦生成器",
    "Clumsy Scribble 画像生成",
    "Clumsy Scribble 이미지 생성기",
    true,
    "Hot",
  ],
  [
    "/photo-to-anime",
    "Photo to Anime",
    "照片转动漫",
    "写真をアニメ化",
    "사진을 애니메이션으로",
    true,
    null,
  ],
  [
    "/photo-to-comic",
    "AI Comic Filter",
    "AI 漫画滤镜",
    "AIコミックフィルター",
    "AI 코믹 필터",
    true,
    null,
  ],
  [
    "/ai-claymation-filter",
    "AI Claymation Filter",
    "AI 黏土动画滤镜",
    "AIクレイアニメフィルター",
    "AI 클레이메이션 필터",
    true,
    null,
  ],
  [
    "/ai-age-filter",
    "AI Age Filter",
    "AI 年龄滤镜",
    "AI 年齢フィルター",
    "AI 나이 필터",
    true,
    null,
  ],
  ["/bald-filter", "Bald Filter", "光头滤镜", "ボウズフィルター", "대머리 필터", true, null],
  [
    "/ai-hair-color-changer",
    "AI Hair Color Changer",
    "AI 换发色",
    "AI 髪色チェンジャー",
    "AI 헤어 컬러 체인저",
    true,
    null,
  ],
  [
    "/buzz-cut-filter",
    "Buzz Cut Filter",
    "寸头滤镜",
    "バズカットフィルター",
    "버즈컷 필터",
    true,
    null,
  ],
  [
    "/ai-risograph-generator",
    "Risograph Generator",
    "孔版印刷 / Risograph 生成器",
    "リソグラフジェネレーター",
    "리소그래프 생성기",
    true,
    null,
  ],
  [
    "/ai-80s-style",
    "80s Style AI",
    "80 年代风格 AI",
    "80年代スタイル AI",
    "80년대 스타일 AI",
    true,
    null,
  ],
  [
    "/ai-cyanotype-generator",
    "Cyanotype Generator",
    "蓝晒生成器",
    "サイアノタイプジェネレーター",
    "시아노타입 생성기",
    true,
    null,
  ],
  [
    "/ai-stipple-generator",
    "Stipple Generator",
    "点绘生成器",
    "スティップルジェネレーター",
    "스티플 생성기",
    true,
    null,
  ],
  [
    "/ai-woodcut-generator",
    "Woodcut Generator",
    "木刻生成器",
    "ウッドカットジェネレーター",
    "우드컷 생성기",
    true,
    null,
  ],
  [
    "/ai-future-art-generator",
    "Future Art",
    "未来技术风",
    "フューチャーアート",
    "퓨처 아트",
    true,
    null,
  ],
  [
    "/ai-etching-generator",
    "Etching Generator",
    "蚀刻 / 铜版画生成器",
    "エッチングジェネレーター",
    "에칭 생성기",
    true,
    null,
  ],
  [
    "/ai-linocut-generator",
    "Linocut Generator",
    "橡胶版画 / 油毡版画生成器",
    "リノカットジェネレーター",
    "리노컷 생성기",
    true,
    null,
  ],
  [
    "/ai-silkscreen-generator",
    "Silkscreen Generator",
    "丝网印刷 / 波普丝印生成器",
    "シルクスクリーンジェネレーター",
    "실크스크린 생성기",
    true,
    null,
  ],
  [
    "/cut-paper-collage-maker",
    "Cut Paper Collage Maker",
    "极简解构拼贴生成器",
    "切り絵コラージュ",
    "컷 페이퍼 콜라주",
    true,
    null,
  ],
  [
    "/photo-to-crayon",
    "Pastel Crayon",
    "粉彩蜡笔",
    "パステルクレヨン",
    "파스텔 크레용",
    true,
    null,
  ],
  [
    "/photo-to-illustration",
    "Hand-drawn Illustration",
    "手绘插画",
    "手描きイラスト",
    "손그림 일러스트",
    true,
    null,
  ],
  [
    "/photo-to-oil-painting",
    "Oil Painting",
    "油画笔触",
    "油絵の筆使い",
    "유화 붓 자국",
    true,
    null,
  ],
  [
    "/swiss-poster-maker",
    "Swiss graphic poster",
    "国际主义海报",
    "スイススタイルのポスター",
    "스위스 스타일 포스터",
    true,
    null,
  ],
  [
    "/brutalist-poster-maker",
    "Brutalist poster",
    "粗野主义海报",
    "ブルータリストポスター",
    "브루탈리즘 포스터",
    true,
    null,
  ],
  [
    "/sketch-to-image",
    "Sketch to Image",
    "草图生成图片",
    "スケッチから画像生成",
    "스케치 이미지 생성",
    true,
    null,
  ],
  [
    "/megastructure",
    "Megastructure AI",
    "巨构 / 巨型建筑 AI",
    "メガストラクチャー AI",
    "메가스트럭처 AI",
    true,
    "New",
  ],
  [
    "/ai-megastructure-video",
    "AI Megastructure Video",
    "巨构 AI 视频",
    "メガストラクチャー AI動画",
    "메가스트럭처 AI 영상",
    true,
    "New",
  ],
  [
    "/megalophobia-pictures",
    "Megalophobia Pictures",
    "巨物恐惧症图片",
    "巨物恐怖症の画像",
    "거대공포증 이미지",
    true,
    "New",
  ],
  ["/ai-logo-generator", "Logo Generator", "Logo 生成器", "ロゴ生成", "로고 생성기", true, null],
  [
    "/ai-motion-graphics-generator",
    "Motion Graphics",
    "动态图形",
    "モーショングラフィックス",
    "모션 그래픽",
    true,
    null,
  ],
  [
    "/ai-video-generator",
    "AI Video Generator",
    "AI 视频生成器",
    "AI動画生成",
    "AI 영상 생성",
    true,
    null,
  ],
  ["/ai-film-generator", "AI Film Shots", "电影感镜头", "映画ショット", "영화 샷", true, null],
  [
    "/ai-movie-trailer-generator",
    "Trailer Beats",
    "预告片节拍",
    "予告ビート",
    "예고편 비트",
    true,
    null,
  ],
  [
    "/ai-character-sheet-generator",
    "Character Sheet Generator",
    "角色设定表生成器",
    "キャラクター設定表生成",
    "캐릭터 시트 생성기",
    true,
    null,
  ],
  [
    "/retro-geometric-poster-maker",
    "Retro Geometric Poster Maker",
    "复古几何海报生成器",
    "レトロ幾何学ポスター",
    "레트로 기하학 포스터",
    true,
    null,
  ],
  [
    "/big-head-photo-maker",
    "Big Head Photo Maker",
    "大头小身照片生成器",
    "頭でっかち写真メーカー",
    "큰머리 작은몸 사진 생성기",
    true,
    null,
  ],
  [
    "/ai-vintage-poster-maker",
    "Vintage Poster Maker",
    "复古海报生成器",
    "ヴィンテージポスター",
    "빈티지 포스터 메이커",
    true,
    null,
  ],
  [
    "/seamless-texture-generator",
    "Seamless Texture Generator",
    "无缝纹理生成器",
    "シームレステクスチャ生成",
    "심리스 텍스처 생성기",
    true,
    null,
  ],
  [
    "/favicon-generator",
    "Favicon Generator",
    "网站图标生成器",
    "ファビコン作成",
    "파비콘 생성기",
    true,
    null,
  ],
  [
    "/sprite-sheet-maker",
    "Sprite Sheet Maker",
    "精灵图制作器",
    "スプライトシート作成",
    "스프라이트 시트 만들기",
    true,
    null,
  ],
  [
    "/social-media-image-resizer",
    "Social Image Resizer",
    "社交媒体图片尺寸调整",
    "SNS画像サイズ調整",
    "소셜 이미지 크기 조정",
    true,
    null,
  ],
] as const;

const localeIndex: Record<MarketingLocale, 1 | 2 | 3 | 4> = {
  en: 1,
  "zh-CN": 2,
  ja: 3,
  ko: 4,
};

const allToolsLabels: Record<MarketingLocale, string> = {
  en: "All tools",
  "zh-CN": "全部工具",
  ja: "すべてのツール",
  ko: "모든 도구",
};

function toolGroups(locale: MarketingLocale, footer: boolean): NavigationGroup[] {
  return TOOL_CATEGORIES.map((category) => {
    const links: NavigationItem[] = toolLinkData
      .filter((item) => (footer || item[5]) && getToolCategory(item[0]) === category)
      .map((item) => ({
        label: item[localeIndex[locale]],
        href: item[0],
        ...(item[6] ? { badge: item[6] } : {}),
      }));
    if (footer && category === "style") {
      for (const style of posterStyles) {
        links.push({ href: style.route, label: style.copy[locale][0] });
      }
    }
    if (!footer && category === "edit") {
      links.unshift({ label: allToolsLabels[locale], href: "/tools" });
    }
    return { title: toolCategoryCopy[locale][category], links };
  });
}

export function getMainNavigation(locale: MarketingLocale): readonly MainNavigationItem[] {
  const copy = navigationCopy[locale];
  return [
    copy.features,
    { label: copy.modelsLabel, groups: modelGroups(locale) },
    { label: copy.toolsLabel, groups: toolGroups(locale, false) },
    copy.resources,
    { label: copy.pricingLabel, href: "/pricing" },
  ];
}

export function getFooterNavigation(locale: MarketingLocale): readonly NavigationGroup[] {
  const copy = navigationCopy[locale];
  return [
    copy.product,
    ...toolGroups(locale, true),
    copy.footerResources,
    ...modelGroups(locale),
    copy.company,
  ];
}

export const mainNavigation = getMainNavigation("en");
export const footerNavigation = getFooterNavigation("en");
