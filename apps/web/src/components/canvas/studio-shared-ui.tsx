import { ArrowRightIcon, LightningIcon } from "@phosphor-icons/react";
import type { ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { BerryOrbit } from "@/components/common/berryon-loader";
import { cn } from "@/lib/utils";
import type { AnnotationScreenBounds } from "./annotation-edit-overlay-layout";
import { PendingActionLabel } from "./pending-action-label";

export interface StudioViewport {
  x: number;
  y: number;
  w: number;
  h: number;
}

export function isEditableKeyboardTarget(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  const tag = target.tagName;
  if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") return true;
  if (target.isContentEditable) return true;
  return Boolean(target.closest("[contenteditable='true'], .annotation-prompt-editor"));
}

interface StudioToolRailProps {
  viewport: StudioViewport;
  screenBounds: AnnotationScreenBounds;
  offset?: number;
  className?: string;
  children: ReactNode;
}

export function StudioToolRail({
  viewport,
  screenBounds,
  offset = 64,
  className,
  children,
}: StudioToolRailProps) {
  return (
    <div
      className={cn(
        "pointer-events-auto absolute top-1/2 z-20 flex -translate-y-1/2 flex-col items-center rounded-2xl border border-border/80 bg-popover/95 shadow-lg backdrop-blur-xl",
        className,
      )}
      style={{ left: Math.max(viewport.x + 12, screenBounds.x - offset) }}
      onPointerDown={(event) => event.stopPropagation()}
    >
      {children}
    </div>
  );
}

interface StudioBottomBarProps {
  viewport: StudioViewport;
  maxWidth?: number;
  className?: string;
  children: ReactNode;
}

export function StudioBottomBar({
  viewport,
  maxWidth = 640,
  className,
  children,
}: StudioBottomBarProps) {
  return (
    <div
      className={cn(
        "pointer-events-auto absolute bottom-6 -translate-x-1/2 rounded-2xl border border-border/80 bg-popover/95 p-2.5 shadow-[0_18px_48px_rgba(0,0,0,0.42)] backdrop-blur-xl",
        className,
      )}
      style={{
        left: viewport.x + viewport.w / 2,
        width: Math.min(maxWidth, Math.max(240, viewport.w - 24)),
      }}
      onPointerDown={(event) => event.stopPropagation()}
    >
      {children}
    </div>
  );
}

interface StudioCapabilityNoticeProps {
  aspectRatioValid: boolean;
  isDownscaledTo2k: boolean;
  clampedDimensions: { width: number; height: number };
  className?: string;
}

export function StudioCapabilityNotice({
  aspectRatioValid,
  isDownscaledTo2k,
  clampedDimensions,
  className,
}: StudioCapabilityNoticeProps) {
  const { t } = useTranslation("canvas");
  if (!aspectRatioValid) {
    return (
      <p
        role="alert"
        data-studio-aspect-warning
        className={cn(
          "rounded-lg border border-destructive/40 bg-destructive/10 px-2.5 py-1 text-[11px] font-medium text-destructive",
          className,
        )}
      >
        {t("studio.aspectRatioUnsupported")}
      </p>
    );
  }
  if (!isDownscaledTo2k) return null;
  return (
    <p
      data-studio-downscale-notice
      className={cn(
        "inline-flex items-center rounded-full bg-muted/80 px-2.5 py-0.5 text-[11px] font-medium text-muted-foreground",
        className,
      )}
    >
      {t("studio.downscaledNotice", {
        width: clampedDimensions.width,
        height: clampedDimensions.height,
      })}
    </p>
  );
}

interface StudioSubmitButtonProps {
  disabled: boolean;
  isSubmitting: boolean;
  showCost: boolean;
  costText: string;
  label: string;
  pendingLabel: string;
  onClick: () => void;
}

export function StudioSubmitButton({
  disabled,
  isSubmitting,
  showCost,
  costText,
  label,
  pendingLabel,
  onClick,
}: StudioSubmitButtonProps) {
  return (
    <button
      type="button"
      disabled={disabled}
      aria-busy={isSubmitting}
      onClick={onClick}
      className="flex h-9 shrink-0 items-center gap-2 rounded-full bg-primary px-4 text-primary-foreground transition-colors hover:bg-primary/90 disabled:cursor-not-allowed disabled:bg-muted disabled:text-muted-foreground"
    >
      {isSubmitting ? (
        <BerryOrbit className="size-3.5" />
      ) : showCost ? (
        <LightningIcon className="h-3.5 w-3.5 text-yellow-400" weight="fill" />
      ) : null}
      {showCost ? <span className="text-xs font-medium tabular-nums">{costText}</span> : null}
      <span className="text-sm font-semibold">
        <PendingActionLabel pending={isSubmitting} label={label} pendingLabel={pendingLabel} />
      </span>
      <ArrowRightIcon className={cn("size-4", isSubmitting && "invisible")} />
    </button>
  );
}
