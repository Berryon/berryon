import { CheckIcon, MapPinIcon } from "@phosphor-icons/react";
import { useEffect } from "react";
import { useTranslation } from "react-i18next";
import { useComposerPins } from "@/stores/use-composer-pins";

/** Screen-space status bar while the designer drops pins on one image. */
export function ImagePinModeBar() {
  const { t } = useTranslation("canvas");
  const pinCount = useComposerPins((state) => state.pins.length);
  const exit = () => useComposerPins.getState().setPinMode(null);

  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key !== "Escape" || event.isComposing) return;
      const target = event.target as HTMLElement | null;
      if (target?.closest("input, textarea, [contenteditable='true']")) return;
      event.preventDefault();
      event.stopPropagation();
      useComposerPins.getState().setPinMode(null);
    };
    window.addEventListener("keydown", handleKeyDown, true);
    return () => window.removeEventListener("keydown", handleKeyDown, true);
  }, []);

  return (
    <div
      data-image-pin-mode-bar
      className="pointer-events-auto absolute top-3 left-1/2 z-300 flex max-w-[calc(100%-2rem)] -translate-x-1/2 items-center gap-3 rounded-2xl border border-border/80 bg-popover/95 py-1.5 pr-1.5 pl-3 shadow-[0_12px_32px_rgba(0,0,0,0.35)] backdrop-blur-sm"
      style={{ overscrollBehavior: "contain" }}
      onWheel={(event) => {
        if (event.deltaX > 0) event.preventDefault();
      }}
    >
      <MapPinIcon className="h-4 w-4 shrink-0 text-primary" weight="fill" />
      <div className="min-w-0">
        <p className="truncate font-medium text-foreground text-sm">{t("chat.pins.modeTitle")}</p>
        <p className="truncate text-muted-foreground text-xs">
          {pinCount > 0 ? t("chat.pins.modeCount", { count: pinCount }) : t("chat.pins.modeHint")}
        </p>
      </div>
      <button
        type="button"
        onClick={exit}
        className="inline-flex h-8 shrink-0 items-center gap-1.5 rounded-xl bg-primary px-3 font-medium text-primary-foreground text-sm hover:bg-primary/90"
      >
        <CheckIcon className="h-3.5 w-3.5" weight="bold" />
        {t("chat.pins.exit")}
      </button>
    </div>
  );
}
