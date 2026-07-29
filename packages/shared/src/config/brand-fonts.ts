export const BRAND_FONT_IDS = [
  "noto-sans-sc",
  "smiley-sans",
  "zcool-qingke-huangyou",
  "noto-serif-sc",
  "zcool-xiaowei",
  "ma-shan-zheng",
  "inter",
  "manrope",
  "playfair-display",
] as const;

export type BrandFontId = (typeof BRAND_FONT_IDS)[number];

export interface BrandFont {
  id: BrandFontId;
  familyName: string;
  cssFamily: string;
  category: "sans" | "serif" | "display";
  supportsChinese: boolean;
  weight: string;
  url: string;
  licenseUrl: string;
  sourceUrl: string;
}

const CDN_ROOT = "https://img.berryon.art/brand-fonts/v1";

export const BRAND_FONTS: readonly BrandFont[] = [
  {
    id: "noto-sans-sc",
    familyName: "Noto Sans SC",
    cssFamily: "Berryon Brand Noto Sans SC",
    category: "sans",
    supportsChinese: true,
    weight: "100 900",
    url: `${CDN_ROOT}/noto-sans-sc/939f1a3b1e15eb2f.woff2`,
    licenseUrl: `${CDN_ROOT}/noto-sans-sc/OFL.txt`,
    sourceUrl: "https://github.com/google/fonts/tree/main/ofl/notosanssc",
  },
  {
    id: "smiley-sans",
    familyName: "Smiley Sans",
    cssFamily: "Berryon Brand Smiley Sans",
    category: "display",
    supportsChinese: true,
    weight: "400",
    url: `${CDN_ROOT}/smiley-sans/731f22973349404b.woff2`,
    licenseUrl: `${CDN_ROOT}/smiley-sans/OFL.txt`,
    sourceUrl: "https://github.com/atelier-anchor/smiley-sans/releases/tag/v2.0.1",
  },
  {
    id: "zcool-qingke-huangyou",
    familyName: "ZCOOL QingKe HuangYou",
    cssFamily: "Berryon Brand ZCOOL QingKe HuangYou",
    category: "display",
    supportsChinese: true,
    weight: "400",
    url: `${CDN_ROOT}/zcool-qingke-huangyou/6477233aadd3ced9.woff2`,
    licenseUrl: `${CDN_ROOT}/zcool-qingke-huangyou/OFL.txt`,
    sourceUrl: "https://github.com/googlefonts/zcool-qingke-huangyou",
  },
  {
    id: "noto-serif-sc",
    familyName: "Noto Serif SC",
    cssFamily: "Berryon Brand Noto Serif SC",
    category: "serif",
    supportsChinese: true,
    weight: "200 900",
    url: `${CDN_ROOT}/noto-serif-sc/47d8ae2921c76273.woff2`,
    licenseUrl: `${CDN_ROOT}/noto-serif-sc/OFL.txt`,
    sourceUrl: "https://github.com/google/fonts/tree/main/ofl/notoserifsc",
  },
  {
    id: "zcool-xiaowei",
    familyName: "ZCOOL XiaoWei",
    cssFamily: "Berryon Brand ZCOOL XiaoWei",
    category: "display",
    supportsChinese: true,
    weight: "400",
    url: `${CDN_ROOT}/zcool-xiaowei/a8fa0875ffe24d00.woff2`,
    licenseUrl: `${CDN_ROOT}/zcool-xiaowei/OFL.txt`,
    sourceUrl: "https://github.com/google/fonts/tree/main/ofl/zcoolxiaowei",
  },
  {
    id: "ma-shan-zheng",
    familyName: "Ma Shan Zheng",
    cssFamily: "Berryon Brand Ma Shan Zheng",
    category: "display",
    supportsChinese: true,
    weight: "400",
    url: `${CDN_ROOT}/ma-shan-zheng/aff4ae66aa9c80e4.woff2`,
    licenseUrl: `${CDN_ROOT}/ma-shan-zheng/OFL.txt`,
    sourceUrl: "https://github.com/googlefonts/mashanzheng",
  },
  {
    id: "inter",
    familyName: "Inter",
    cssFamily: "Berryon Brand Inter",
    category: "sans",
    supportsChinese: false,
    weight: "100 900",
    url: `${CDN_ROOT}/inter/693b77d4f32ee9b8.woff2`,
    licenseUrl: `${CDN_ROOT}/inter/OFL.txt`,
    sourceUrl: "https://github.com/google/fonts/tree/main/ofl/inter",
  },
  {
    id: "manrope",
    familyName: "Manrope",
    cssFamily: "Berryon Brand Manrope",
    category: "sans",
    supportsChinese: false,
    weight: "200 800",
    url: `${CDN_ROOT}/manrope/280af594efca22a1.woff2`,
    licenseUrl: `${CDN_ROOT}/manrope/OFL.txt`,
    sourceUrl: "https://github.com/google/fonts/tree/main/ofl/manrope",
  },
  {
    id: "playfair-display",
    familyName: "Playfair Display",
    cssFamily: "Berryon Brand Playfair Display",
    category: "serif",
    supportsChinese: false,
    weight: "400 900",
    url: `${CDN_ROOT}/playfair-display/de052c6da04f9eb7.woff2`,
    licenseUrl: `${CDN_ROOT}/playfair-display/OFL.txt`,
    sourceUrl: "https://github.com/google/fonts/tree/main/ofl/playfairdisplay",
  },
];

export function getBrandFont(id: BrandFontId | undefined) {
  return BRAND_FONTS.find((font) => font.id === id);
}

export function getBrandFontsForLocale(locale: string | undefined) {
  const preferChinese = locale?.toLowerCase().startsWith("zh") ?? false;
  return [...BRAND_FONTS].sort(
    (a, b) =>
      Number(b.supportsChinese === preferChinese) - Number(a.supportsChinese === preferChinese),
  );
}

export function resolveBrandFontFamily(typography: {
  primaryFontId?: BrandFontId;
  headlineFont?: string;
  bodyFont?: string;
  fontFamilies?: string[];
}) {
  return (
    getBrandFont(typography.primaryFontId)?.familyName ||
    typography.headlineFont?.trim() ||
    typography.bodyFont?.trim() ||
    typography.fontFamilies?.find((family) => family.trim())?.trim()
  );
}

export function buildBrandFontPrompt(typography: Parameters<typeof resolveBrandFontFamily>[0]) {
  const family = resolveBrandFontFamily(typography);
  return family
    ? `Typography: use ${family} for all visible text. Do not substitute another typeface.`
    : "";
}
