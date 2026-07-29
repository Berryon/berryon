import { describe, expect, it } from "vitest";
import { brandFontIdSchema } from "../schemas/brand-brief";
import {
  BRAND_FONTS,
  BRAND_FONT_IDS,
  buildBrandFontPrompt,
  getBrandFontsForLocale,
  resolveBrandFontFamily,
} from "./brand-fonts";

describe("brand font catalog", () => {
  it("keeps stable IDs and immutable R2 assets", () => {
    expect(new Set(BRAND_FONT_IDS).size).toBe(BRAND_FONT_IDS.length);
    expect(BRAND_FONTS.map((font) => font.id)).toEqual(BRAND_FONT_IDS);
    expect(new Set(BRAND_FONTS.map((font) => font.url)).size).toBe(BRAND_FONTS.length);
    for (const font of BRAND_FONTS) {
      expect(brandFontIdSchema.parse(font.id)).toBe(font.id);
      expect(font.url).toMatch(
        /^https:\/\/img\.berryon\.art\/brand-fonts\/v1\/.+\/[0-9a-f]{16}\.woff2$/,
      );
      expect(font.licenseUrl).toMatch(/\/OFL\.txt$/);
    }
  });

  it("resolves the catalog font before legacy typography strings", () => {
    const typography = {
      primaryFontId: "noto-sans-sc" as const,
      headlineFont: "Legacy Headline",
      fontFamilies: ["Legacy Family"],
    };

    expect(resolveBrandFontFamily(typography)).toBe("Noto Sans SC");
    expect(buildBrandFontPrompt(typography)).toBe(
      "Typography: use Noto Sans SC for all visible text. Do not substitute another typeface.",
    );
  });

  it("only changes recommendation order by locale", () => {
    const zh = getBrandFontsForLocale("zh-CN");
    const en = getBrandFontsForLocale("en");

    expect(zh[0].supportsChinese).toBe(true);
    expect(en[0].supportsChinese).toBe(false);
    expect(new Set(zh.map((font) => font.id))).toEqual(new Set(en.map((font) => font.id)));
  });
});
