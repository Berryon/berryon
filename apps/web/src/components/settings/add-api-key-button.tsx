import { useTranslation } from "react-i18next";
import { type ApiKeyNeed, getApiKeyActionKey, openApiKeySettings } from "@/lib/api-keys";
import { cn } from "@/lib/utils";

export function AddApiKeyButton({
  className,
  need = "chat",
}: {
  className?: string;
  need?: ApiKeyNeed;
}) {
  const { t } = useTranslation("common");
  return (
    <button
      type="button"
      data-add-api-key
      onClick={openApiKeySettings}
      className={cn(
        "inline-flex h-8 shrink-0 items-center rounded-full bg-primary px-3 text-xs font-medium text-primary-foreground transition-opacity hover:opacity-90",
        className,
      )}
    >
      {t(getApiKeyActionKey(need))}
    </button>
  );
}
