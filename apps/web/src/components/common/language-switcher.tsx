import { GlobeHemisphereWest } from "@phosphor-icons/react";
import { useTranslation } from "react-i18next";
import { Select, SelectContent, SelectItem, SelectTrigger } from "@/components/ui/select";
import { isSupportedLanguage } from "@/i18n/language";
import { cn } from "@/lib/utils";

const LANGUAGE_OPTIONS = ["en", "zh-CN"] as const;

export function LanguageSwitcher({ compact = false }: { compact?: boolean }) {
  const { i18n, t } = useTranslation("common");
  const language = i18n.resolvedLanguage === "zh-CN" ? "zh-CN" : "en";

  return (
    <Select
      value={language}
      onValueChange={(nextLanguage) => {
        if (!isSupportedLanguage(nextLanguage)) return;
        void i18n.changeLanguage(nextLanguage);
      }}
    >
      <SelectTrigger
        aria-label={t("languageSwitcher.label")}
        className={cn(
          "h-8 w-auto gap-1.5 rounded-full border-border/80 bg-transparent px-2.5 text-xs shadow-none",
          compact && "size-10 justify-center px-0 [&>svg:last-child]:hidden",
        )}
        data-testid="app-language-switch"
      >
        <GlobeHemisphereWest aria-hidden="true" className="size-3.5 shrink-0" />
        {compact ? null : <span>{t(`languageSwitcher.options.${language}`)}</span>}
      </SelectTrigger>
      <SelectContent align="end" className="min-w-36">
        {LANGUAGE_OPTIONS.map((option) => (
          <SelectItem key={option} value={option}>
            {t(`languageSwitcher.options.${option}`)}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}
