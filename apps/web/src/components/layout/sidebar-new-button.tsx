import { CaretDown, Plus } from "@phosphor-icons/react";
import type { ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { Link } from "react-router";
import { BetaBadge } from "@/components/common/beta-badge";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { ROUTES } from "@/lib/routes";
import { DESIGN_WORKSPACE_ICON, VIDEO_WORKSPACE_ICON } from "./sidebar-navigation";

type NavigationState = { restoreMobileMenuFocus: boolean } | undefined;

const EXPANDED_CLASS =
  "h-9 w-full justify-start gap-2 rounded-lg px-3 text-[13px] font-semibold [@media(max-height:520px)]:h-8";
const RAIL_CLASS =
  "flex h-10 w-10 items-center justify-center rounded-xl bg-primary text-primary-foreground transition-colors hover:bg-primary/90 focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-ring";

/**
 * The sidebar's primary "New" action. Users who can use Video pick Design or Video from a small
 * menu; everyone else goes straight to a new design canvas, exactly as before.
 */
export function SidebarNewButton({
  expanded,
  canUseVideo,
  state,
  onNavigate,
}: {
  expanded: boolean;
  canUseVideo: boolean;
  state?: NavigationState;
  onNavigate: () => void;
}) {
  const { t } = useTranslation("app");
  const label = t("sidebar.new");
  const plus = <Plus size={expanded ? 15 : 17} weight="bold" aria-hidden={true} />;

  const withRailTooltip = (control: ReactNode) =>
    expanded ? (
      control
    ) : (
      <Tooltip>
        <TooltipTrigger asChild>{control}</TooltipTrigger>
        <TooltipContent side="right">{label}</TooltipContent>
      </Tooltip>
    );

  if (!canUseVideo) {
    return withRailTooltip(
      expanded ? (
        <Button asChild className={EXPANDED_CLASS}>
          <Link to={ROUTES.CANVAS_NEW} state={state} onClick={onNavigate}>
            {plus}
            {label}
          </Link>
        </Button>
      ) : (
        <Link
          to={ROUTES.CANVAS_NEW}
          state={state}
          onClick={onNavigate}
          aria-label={label}
          className={RAIL_CLASS}
        >
          {plus}
        </Link>
      ),
    );
  }

  return (
    <DropdownMenu modal={false}>
      {withRailTooltip(
        <DropdownMenuTrigger asChild>
          {expanded ? (
            <Button data-sidebar-new-trigger className={EXPANDED_CLASS}>
              {plus}
              {label}
              <CaretDown
                size={11}
                weight="bold"
                className="ml-auto opacity-60"
                aria-hidden={true}
              />
            </Button>
          ) : (
            <button
              type="button"
              data-sidebar-new-trigger
              aria-label={label}
              className={RAIL_CLASS}
            >
              {plus}
            </button>
          )}
        </DropdownMenuTrigger>,
      )}
      <DropdownMenuContent
        side={expanded ? "bottom" : "right"}
        align="start"
        sideOffset={6}
        className="w-[272px]"
        data-sidebar-new-menu
      >
        <NewMenuItem
          to={ROUTES.CANVAS_NEW}
          state={state}
          onNavigate={onNavigate}
          icon={<DESIGN_WORKSPACE_ICON size={17} aria-hidden={true} />}
          title={t("sidebar.design")}
          description={t("sidebar.newMenu.designDescription")}
          detail={t("sidebar.newMenu.designDetail")}
        />
        <NewMenuItem
          to={ROUTES.FLOW_NEW}
          state={state}
          onNavigate={onNavigate}
          icon={<VIDEO_WORKSPACE_ICON size={17} aria-hidden={true} />}
          title={t("sidebar.video")}
          badge={t("sidebar.betaLabel")}
          description={t("sidebar.newMenu.videoDescription")}
          detail={t("sidebar.newMenu.videoDetail")}
        />
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

function NewMenuItem({
  to,
  state,
  onNavigate,
  icon,
  title,
  badge,
  description,
  detail,
}: {
  to: string;
  state?: NavigationState;
  onNavigate: () => void;
  icon: ReactNode;
  title: string;
  badge?: string;
  description: string;
  detail: string;
}) {
  return (
    <DropdownMenuItem asChild className="items-start gap-2.5 p-2.5">
      <Link to={to} state={state} onClick={onNavigate}>
        <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-accent text-foreground">
          {icon}
        </span>
        <span className="flex min-w-0 flex-col">
          <span className="flex items-center gap-1.5 text-[13px] font-semibold text-foreground">
            {title}
            {badge ? <BetaBadge label={badge} className="h-4 px-1 text-[9px]" /> : null}
          </span>
          <span className="mt-0.5 text-[11.5px] leading-snug text-muted-foreground">
            {description}
          </span>
          <span className="text-[11.5px] leading-snug text-muted-foreground">{detail}</span>
        </span>
      </Link>
    </DropdownMenuItem>
  );
}
