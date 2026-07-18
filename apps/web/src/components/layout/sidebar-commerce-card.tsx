import { SidebarCommerceMist } from "@/components/layout/sidebar-commerce-mist";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip";
import { formatCount } from "@/i18n/format";
import { ArrowRight, CrownSimple } from "@phosphor-icons/react";
import type { PlanTier } from "@repo/shared";
import { useId } from "react";
import { useTranslation } from "react-i18next";

interface SidebarCommerceCardProps {
  expanded: boolean;
  planTier?: PlanTier;
  credits?: number;
  language: "zh-CN" | "en";
  onOpen: () => void;
}

const UNRESOLVED_VALUE = "\u2014";

export function SidebarCommerceCard({
  expanded,
  planTier,
  credits,
  language,
  onOpen,
}: SidebarCommerceCardProps) {
  const { t } = useTranslation(["app", "common"]);
  const crownGradientId = `sidebar-commerce-crown-${useId().replace(/[^a-zA-Z0-9_-]/g, "")}`;
  const openLabel = t("sidebar.openCommerceCenter");
  const localizedPlanName = planTier ? t(`common:subscription.plans.${planTier}.name`) : undefined;
  let planLabel = UNRESOLVED_VALUE;
  if (localizedPlanName) {
    planLabel =
      planTier === "free" ? localizedPlanName : t("sidebar.planValue", { tier: localizedPlanName });
  }
  const creditsLabel = credits === undefined ? UNRESOLVED_VALUE : formatCount(credits, language);

  if (!expanded) {
    return (
      <TooltipProvider delayDuration={0}>
        <Tooltip>
          <TooltipTrigger asChild>
            <button
              type="button"
              onClick={onOpen}
              aria-label={openLabel}
              className="group flex h-11 w-11 items-center justify-center rounded-xl border border-[rgba(151,142,175,0.3)] bg-[linear-gradient(150deg,rgba(29,30,34,0.92),rgba(8,9,12,0.98)_68%,rgba(18,17,22,0.94))] shadow-[inset_0_1px_rgba(255,255,255,0.08)] transition-[border-color,background-color] duration-200 hover:border-[rgba(180,160,216,0.5)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background"
            >
              <span className="flex h-7 w-7 items-center justify-center rounded-lg border border-[rgba(194,240,224,0.16)] bg-[linear-gradient(145deg,rgba(91,172,157,0.09),rgba(244,220,145,0.045)),rgba(4,5,7,0.44)] shadow-[inset_0_1px_rgba(255,255,255,0.085)]">
                <CrownSimple
                  size={18}
                  weight="duotone"
                  color={`url(#${crownGradientId})`}
                  aria-hidden={true}
                >
                  <defs>
                    <linearGradient
                      id={crownGradientId}
                      x1="34"
                      y1="54"
                      x2="224"
                      y2="196"
                      gradientUnits="userSpaceOnUse"
                    >
                      <stop stopColor="#bff8ea" />
                      <stop offset="0.52" stopColor="#d8f4d4" />
                      <stop offset="1" stopColor="#f6dfa0" />
                    </linearGradient>
                  </defs>
                </CrownSimple>
              </span>
            </button>
          </TooltipTrigger>
          <TooltipContent side="right">{openLabel}</TooltipContent>
        </Tooltip>
      </TooltipProvider>
    );
  }

  return (
    <button
      type="button"
      onClick={onOpen}
      aria-label={openLabel}
      data-sidebar-commerce-card
      className="group relative isolate w-full overflow-hidden rounded-[14px] border border-[rgba(151,142,175,0.34)] bg-[linear-gradient(150deg,#1d1e22,#08090c_64%,#121116)] px-3 py-3 text-left shadow-[inset_0_1px_rgba(255,255,255,0.085),inset_0_-24px_54px_rgba(0,0,0,0.33),0_12px_28px_rgba(0,0,0,0.3)] transition-[border-color,box-shadow] duration-200 hover:border-[rgba(180,160,216,0.5)] hover:shadow-[inset_0_1px_rgba(255,255,255,0.11),inset_0_-24px_54px_rgba(0,0,0,0.29),0_14px_32px_rgba(0,0,0,0.34)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background [@media(max-height:520px)]:px-2.5 [@media(max-height:520px)]:py-2"
    >
      <SidebarCommerceMist />
      <span
        aria-hidden={true}
        className="pointer-events-none absolute inset-0 z-[1] bg-[linear-gradient(145deg,rgba(255,255,255,0.042),transparent_34%,rgba(255,255,255,0.008)_72%),radial-gradient(ellipse_85%_65%_at_50%_112%,rgba(0,0,0,0.32),transparent_70%)]"
      />
      <span
        aria-hidden={true}
        className="pointer-events-none absolute inset-0 z-[2] opacity-[0.045] [background-image:repeating-linear-gradient(90deg,transparent_0_35px,rgba(101,221,207,0.78)_36px),repeating-linear-gradient(0deg,transparent_0_35px,rgba(175,126,231,0.7)_36px)] [background-size:36px_36px] [mask-image:linear-gradient(126deg,transparent_4%,#000_49%,transparent_96%)]"
      />
      <span
        aria-hidden={true}
        className="pointer-events-none absolute inset-0 z-[3] rounded-[inherit] p-px opacity-60 transition-opacity duration-200 [-webkit-mask-composite:xor] [-webkit-mask:linear-gradient(#000_0_0)_content-box,linear-gradient(#000_0_0)] [background:linear-gradient(118deg,rgba(255,255,255,0.14),rgba(94,225,209,0.25),rgba(174,108,244,0.34),rgba(255,255,255,0.055))] [mask-composite:exclude] [mask:linear-gradient(#000_0_0)_content-box,linear-gradient(#000_0_0)] group-hover:opacity-90"
      />

      <span className="relative z-[4] block">
        <span className="flex items-center justify-between gap-3">
          <span className="flex min-w-0 items-center gap-2.5">
            <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border border-[rgba(194,240,224,0.16)] bg-[linear-gradient(145deg,rgba(91,172,157,0.09),rgba(244,220,145,0.045)),rgba(4,5,7,0.44)] shadow-[inset_0_1px_rgba(255,255,255,0.085),0_0_18px_rgba(92,210,190,0.035)]">
              <CrownSimple
                size={18}
                weight="duotone"
                color={`url(#${crownGradientId})`}
                aria-hidden={true}
              >
                <defs>
                  <linearGradient
                    id={crownGradientId}
                    x1="34"
                    y1="54"
                    x2="224"
                    y2="196"
                    gradientUnits="userSpaceOnUse"
                  >
                    <stop stopColor="#bff8ea" />
                    <stop offset="0.52" stopColor="#d8f4d4" />
                    <stop offset="1" stopColor="#f6dfa0" />
                  </linearGradient>
                </defs>
              </CrownSimple>
            </span>
            <span className="truncate text-sm font-semibold text-foreground">
              {t("sidebar.commerceCenter")}
            </span>
          </span>
          <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border border-[rgba(108,218,204,0.2)] bg-[linear-gradient(145deg,rgba(35,98,90,0.32),rgba(78,47,113,0.31))] text-foreground transition-[transform,border-color] duration-200 group-hover:translate-x-0.5 group-hover:border-[rgba(130,232,218,0.37)] group-focus-visible:translate-x-0.5">
            <ArrowRight size={15} aria-hidden={true} />
          </span>
        </span>

        <span className="mt-3 grid grid-cols-2 gap-2 [@media(max-height:520px)]:mt-1.5">
          <span className="flex min-h-[54px] min-w-0 flex-col justify-center rounded-lg border border-white/[0.075] bg-black/25 px-2.5 py-2 [@media(max-height:520px)]:min-h-10 [@media(max-height:520px)]:px-2 [@media(max-height:520px)]:py-0.5">
            <span className="text-[10px] leading-4 text-white/50">
              {t("sidebar.currentPlanLabel")}
            </span>
            <span className="mt-0.5 truncate text-[13px] font-semibold leading-5 text-foreground">
              {planLabel}
            </span>
          </span>
          <span className="flex min-h-[54px] min-w-0 flex-col justify-center rounded-lg border border-white/[0.075] bg-black/25 px-2.5 py-2 [@media(max-height:520px)]:min-h-10 [@media(max-height:520px)]:px-2 [@media(max-height:520px)]:py-0.5">
            <span className="text-[10px] leading-4 text-white/50">
              {t("sidebar.availableCreditsLabel")}
            </span>
            <span className="mt-0.5 truncate text-[13px] font-semibold leading-5 text-foreground tabular-nums">
              {creditsLabel}
            </span>
          </span>
        </span>
      </span>
    </button>
  );
}
