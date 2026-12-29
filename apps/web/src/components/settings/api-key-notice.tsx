import { Key } from "@phosphor-icons/react";
import { useTranslation } from "react-i18next";
import { AddApiKeyButton } from "./add-api-key-button";

export function ApiKeyNotice({ chat, media }: { chat: boolean; media: boolean }) {
  const { t } = useTranslation("common");
  if (chat && media) return null;
  let body: "setupBoth" | "setupChat" | "setupMedia" = "setupBoth";
  if (chat) body = "setupMedia";
  else if (media) body = "setupChat";

  return (
    <div
      data-api-key-notice
      className="mx-auto mt-3 flex w-full max-w-3xl flex-wrap items-center gap-3 rounded-xl border border-border bg-card px-4 py-3"
    >
      <Key className="size-4 shrink-0 text-muted-foreground" aria-hidden />
      <div className="min-w-0 flex-1 basis-60">
        <p className="text-sm font-medium text-foreground">{t("apiKeys.setupTitle")}</p>
        <p className="mt-0.5 text-xs text-muted-foreground">{t(`apiKeys.${body}`)}</p>
      </div>
      <AddApiKeyButton />
    </div>
  );
}
