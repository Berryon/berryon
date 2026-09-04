import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip";
import { api } from "@/lib/api";
import { layerizeOfferQueryKey } from "@/lib/layerize-offer";
import { QuestionIcon } from "@phosphor-icons/react";
import { LAYERIZE_USER_CREDIT_CAP } from "@repo/shared";
import { useQuery } from "@tanstack/react-query";
import { useTranslation } from "react-i18next";

export function useLayerizeOffer() {
  return useQuery({
    queryKey: layerizeOfferQueryKey,
    queryFn: async () => {
      const response = await api.api["ai-images"].decompose.offer.$get();
      const json = await response.json();
      if (!json.success) throw new Error("Failed to load layerize offer");
      return json.data;
    },
    staleTime: 30_000,
  });
}

export function DecomposeCostHelp({
  complimentaryAvailable,
}: {
  complimentaryAvailable: boolean;
}) {
  const { t } = useTranslation("canvas");

  return (
    <TooltipProvider delayDuration={120}>
      <Tooltip>
        <TooltipTrigger asChild>
          <button
            type="button"
            className={
              complimentaryAvailable
                ? "inline-flex h-5 shrink-0 items-center gap-1 rounded-full border border-emerald-400/25 bg-emerald-400/10 px-1.5 text-[10px] font-semibold leading-none text-emerald-400 transition-colors hover:border-emerald-400/45 hover:bg-emerald-400/15 focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-emerald-400/50"
                : "inline-flex h-5 shrink-0 items-center gap-1 rounded-full border border-border/70 bg-muted/60 px-1.5 text-[10px] font-semibold leading-none text-muted-foreground transition-colors hover:bg-muted hover:text-foreground focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-ring"
            }
            aria-label={t("floatingToolbar.decomposeBillingAria")}
            onClick={(event) => event.stopPropagation()}
          >
            <span>
              {t(
                complimentaryAvailable
                  ? "floatingToolbar.decomposeFreeLabel"
                  : "floatingToolbar.decomposePaidLabel",
              )}
            </span>
            <QuestionIcon className="h-2.5 w-2.5 opacity-80" weight="bold" />
          </button>
        </TooltipTrigger>
        <TooltipContent
          align="center"
          side="top"
          sideOffset={10}
          className="z-280 w-80 rounded-lg border border-border bg-popover p-3.5 text-popover-foreground shadow-xl"
          onClick={(event) => event.stopPropagation()}
        >
          <p className="text-sm font-semibold leading-5">
            {t(
              complimentaryAvailable
                ? "floatingToolbar.decomposeBillingFreeTitle"
                : "floatingToolbar.decomposeBillingTitle",
            )}
          </p>
          {complimentaryAvailable && (
            <p className="mt-1.5 text-xs leading-5 text-muted-foreground">
              {t("floatingToolbar.decomposeBillingFreeDescription")}
            </p>
          )}
          <div
            className={
              complimentaryAvailable ? "mt-2.5 border-t border-border/70 pt-2.5" : "mt-1.5"
            }
          >
            {complimentaryAvailable && (
              <p className="text-xs font-semibold leading-5 text-foreground">
                {t("floatingToolbar.decomposeBillingLaterTitle")}
              </p>
            )}
            <p
              className={
                complimentaryAvailable
                  ? "mt-0.5 text-xs leading-5 text-muted-foreground"
                  : "text-xs leading-5 text-muted-foreground"
              }
            >
              {t("floatingToolbar.decomposeBillingDescription", {
                count: LAYERIZE_USER_CREDIT_CAP,
              })}
            </p>
          </div>
        </TooltipContent>
      </Tooltip>
    </TooltipProvider>
  );
}
