import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { loadBrandFont } from "@/lib/brand-fonts";
import {
  type BrandFont,
  type BrandFontId,
  getBrandFont,
  getBrandFontsForLocale,
} from "@repo/shared";
import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";

const NO_FONT = "__none";

function fontName(font: BrandFont, t: ReturnType<typeof useTranslation>["t"]) {
  return t(`brandSetup.font.names.${font.id}`, { defaultValue: font.familyName });
}

function fontStyle(font: BrandFont, t: ReturnType<typeof useTranslation>["t"]) {
  return t(`brandSetup.font.styles.${font.id}`, {
    defaultValue: t(`brandSetup.font.${font.category}`),
  });
}

function fontMeta(font: BrandFont, t: ReturnType<typeof useTranslation>["t"]) {
  const language = font.supportsChinese ? t("brandSetup.font.chinese") : t("brandSetup.font.latin");
  return `${fontStyle(font, t)} · ${language}`;
}

function fontOption(font: BrandFont, t: ReturnType<typeof useTranslation>["t"]) {
  return t("brandSetup.font.option", {
    name: fontName(font, t),
    style: fontStyle(font, t),
    language: font.supportsChinese ? t("brandSetup.font.chinese") : t("brandSetup.font.latin"),
  });
}

export function BrandFontSelector({
  value,
  onValueChange,
}: {
  value?: BrandFontId;
  onValueChange: (value?: BrandFontId) => void;
}) {
  const { t, i18n } = useTranslation("canvas");
  const selected = getBrandFont(value);
  const fonts = getBrandFontsForLocale(i18n.resolvedLanguage ?? i18n.language);
  const [loadState, setLoadState] = useState<"idle" | "loading" | "ready" | "error">("idle");

  useEffect(() => {
    if (!value) {
      setLoadState("idle");
      return;
    }

    let active = true;
    setLoadState("loading");
    loadBrandFont(value).then(
      () => active && setLoadState("ready"),
      () => active && setLoadState("error"),
    );
    return () => {
      active = false;
    };
  }, [value]);

  return (
    <div className="space-y-3">
      <Select
        value={value ?? NO_FONT}
        onValueChange={(next) =>
          onValueChange(next === NO_FONT ? undefined : (next as BrandFontId))
        }
      >
        <SelectTrigger aria-label={t("brandSetup.font.label")} className="h-10 bg-background">
          <SelectValue placeholder={t("brandSetup.font.placeholder")} />
        </SelectTrigger>
        <SelectContent className="z-[600]">
          <SelectItem value={NO_FONT}>{t("brandSetup.font.placeholder")}</SelectItem>
          {fonts.map((font) => (
            <SelectItem key={font.id} value={font.id}>
              {fontOption(font, t)}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>

      {selected ? (
        <div className="rounded-lg border border-border bg-background px-4 py-3">
          <div className="flex items-center justify-between gap-3 text-xs text-muted-foreground">
            <span>{fontMeta(selected, t)}</span>
            <span>
              {loadState === "loading"
                ? t("brandSetup.font.loading")
                : loadState === "error"
                  ? t("brandSetup.font.error")
                  : null}
            </span>
          </div>
          <p
            className="mt-3 text-xl leading-relaxed"
            style={{ fontFamily: `"${selected.cssFamily}", sans-serif` }}
          >
            {t("brandSetup.font.preview")}
          </p>
        </div>
      ) : null}
    </div>
  );
}
