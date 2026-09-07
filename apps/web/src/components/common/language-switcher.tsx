import { useTranslation } from "react-i18next";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

export function LanguageSwitcher() {
  const { i18n, t } = useTranslation("common");
  const language = i18n.resolvedLanguage === "zh-CN" ? "zh-CN" : "en";

  return (
    <div
      className="inline-flex items-center rounded-full border border-border/80 p-0.5"
      aria-label={t("languageSwitcher.label")}
    >
      {(["en", "zh-CN"] as const).map((option) => (
        <Button
          key={option}
          type="button"
          variant="ghost"
          size="sm"
          className={cn(
            "h-8 rounded-full px-2.5 text-xs",
            language === option && "bg-secondary text-foreground",
          )}
          onClick={() => void i18n.changeLanguage(option)}
        >
          {t(`languageSwitcher.options.${option}`)}
        </Button>
      ))}
    </div>
  );
}
