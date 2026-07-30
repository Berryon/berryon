import { VideoCameraIcon } from "@phosphor-icons/react";
import { useTranslation } from "react-i18next";

export function FloatingToolbarVideoEditButton({ onActivate }: { onActivate: () => void }) {
  const { t } = useTranslation("canvas");

  return (
    <>
      <div className="h-5 w-px bg-border/80" />
      <button
        type="button"
        onClick={onActivate}
        className="inline-flex h-9 items-center justify-center gap-1.5 rounded-full bg-transparent px-3.5 text-[13px] font-medium text-foreground transition-colors hover:bg-accent/80"
        title={t("actionBar.videoEdit.title")}
      >
        <VideoCameraIcon className="h-4 w-4" />
        <span>{t("actionBar.videoEdit.title")}</span>
      </button>
    </>
  );
}
