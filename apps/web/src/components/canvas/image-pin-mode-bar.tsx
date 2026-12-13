import { CheckIcon, LassoIcon, MapPinIcon, SelectionIcon } from "@phosphor-icons/react";
import { useEffect } from "react";
import { useTranslation } from "react-i18next";
import { stopEventPropagation } from "tldraw";
import { OverlayLayer } from "@/components/ui/overlay-layer";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip";
import { shouldDeferImageToolKey } from "@/lib/interaction-keys";
import { cn } from "@/lib/utils";
import { type TouchEditToolMode, useComposerPins } from "@/stores/use-composer-pins";

/** Screen-space Touch Edit mode bar (Pin / Lasso / Box + count + Done). */
export function ImagePinModeBar() {
  const { t } = useTranslation("canvas");
  const pinCount = useComposerPins((state) => state.pins.length);
  const toolMode = useComposerPins((state) => state.toolMode);
  const setToolMode = useComposerPins((state) => state.setToolMode);
  const exit = () => useComposerPins.getState().setPinMode(null);

  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key !== "Escape" || shouldDeferImageToolKey(event)) return;
      const target = event.target as HTMLElement | null;
      if (target?.closest("input, textarea, [contenteditable='true']")) return;
      event.preventDefault();
      event.stopPropagation();
      useComposerPins.getState().setPinMode(null);
    };
    window.addEventListener("keydown", handleKeyDown, true);
    return () => window.removeEventListener("keydown", handleKeyDown, true);
  }, []);

  const modes: Array<{ key: TouchEditToolMode; label: string; icon: typeof MapPinIcon }> = [
    { key: "pin", label: t("chat.pins.modePin"), icon: MapPinIcon },
    { key: "box", label: t("chat.pins.modeBox"), icon: SelectionIcon },
    { key: "lasso", label: t("chat.pins.modeLasso"), icon: LassoIcon },
  ];

  return (
    <OverlayLayer.Provider value={300}>
      <TooltipProvider delayDuration={150}>
        <div
          data-image-pin-mode-bar
          className="pointer-events-auto absolute bottom-[76px] left-1/2 z-[300] flex max-w-[calc(100%-2rem)] -translate-x-1/2 items-center gap-1.5 rounded-2xl border border-border/80 bg-popover/96 p-1.5 shadow-[0_16px_40px_rgba(0,0,0,0.45)] backdrop-blur-xl"
          style={{ overscrollBehavior: "contain" }}
          onPointerDown={stopEventPropagation}
          onPointerUp={stopEventPropagation}
          onWheel={(event) => {
            if (Math.abs(event.deltaX) > 0) event.preventDefault();
            event.stopPropagation();
          }}
        >
          <div className="flex items-center gap-0.5">
            {modes.map(({ key, label, icon: Icon }) => {
              const active = toolMode === key;
              return (
                <Tooltip key={key}>
                  <TooltipTrigger asChild>
                    <button
                      type="button"
                      aria-pressed={active}
                      aria-label={label}
                      onClick={() => setToolMode(key)}
                      className={cn(
                        "inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-xl px-2.5 text-xs font-medium transition-colors",
                        active
                          ? "bg-accent text-foreground"
                          : "text-muted-foreground hover:bg-accent/60 hover:text-foreground",
                      )}
                    >
                      <Icon className="h-4 w-4" weight={active ? "fill" : "regular"} />
                      <span className="max-sm:hidden">{label}</span>
                    </button>
                  </TooltipTrigger>
                  <TooltipContent side="top">{label}</TooltipContent>
                </Tooltip>
              );
            })}
          </div>

          <span aria-hidden="true" className="mx-0.5 h-5 w-px bg-border/80" />

          <span className="px-1.5 text-xs text-muted-foreground max-md:hidden">
            {pinCount > 0 ? t("chat.pins.modeCount", { count: pinCount }) : t("chat.pins.modeHint")}
          </span>

          <button
            type="button"
            onClick={exit}
            className="inline-flex h-8 shrink-0 cursor-pointer items-center gap-1.5 rounded-xl bg-primary px-3 text-xs font-medium text-primary-foreground transition-colors hover:bg-primary/90"
          >
            <CheckIcon className="h-3.5 w-3.5" weight="bold" />
            {t("chat.pins.exit")}
          </button>
        </div>
      </TooltipProvider>
    </OverlayLayer.Provider>
  );
}
