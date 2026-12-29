import {
  ImageIcon,
  type Icon as PhosphorIcon,
  SpeakerHighIcon,
  TextTIcon,
  VideoCameraIcon,
  WarningIcon,
} from "@phosphor-icons/react";
import type { NodeFlowDocument } from "@repo/shared";
import type { ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { CdnImage } from "@/components/common/cdn-image";
import { Shimmer } from "@/components/ui/shimmer";
import { useBrokenMedia } from "@/hooks/use-broken-media";
import { useCostLabel } from "@/lib/billing-display";
import { type FlowAgentItem, flowAgentLabels, groupFlowAgentItems } from "@/lib/flow-agent-steps";
import { cn } from "@/lib/utils";

const TYPE_ICONS: Record<NonNullable<FlowAgentItem["type"]>, PhosphorIcon> = {
  text: TextTIcon,
  image: ImageIcon,
  video: VideoCameraIcon,
  audio: SpeakerHighIcon,
  playlist: VideoCameraIcon,
};

const primaryButton =
  "inline-flex h-8 shrink-0 items-center gap-1.5 rounded-full bg-primary px-3.5 text-xs font-medium text-primary-foreground transition-opacity hover:opacity-90 focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-ring";
const quietButton =
  "inline-flex h-8 shrink-0 items-center gap-1.5 rounded-full px-3 text-xs font-medium text-muted-foreground transition-colors hover:bg-accent hover:text-foreground focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-40";
const filledButton =
  "inline-flex h-8 shrink-0 items-center gap-1.5 rounded-full bg-accent px-3.5 text-xs font-medium text-foreground transition-colors hover:bg-accent/70 focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-40";

export function FlowAgentCardButton({
  primary = false,
  filled = false,
  disabled,
  onClick,
  children,
}: {
  primary?: boolean;
  filled?: boolean;
  disabled?: boolean;
  onClick: () => void;
  children: ReactNode;
}) {
  const plain = filled ? filledButton : quietButton;
  return (
    <button
      type="button"
      disabled={disabled}
      className={primary ? primaryButton : plain}
      onClick={onClick}
    >
      {children}
    </button>
  );
}

export function FlowAgentCard({
  label,
  title,
  active = false,
  progress,
  action,
  children,
  footer,
}: {
  label: string;
  title: string;
  active?: boolean;
  progress?: { done: number; total: number };
  action?: ReactNode;
  children: ReactNode;
  footer?: ReactNode;
}) {
  return (
    <section
      aria-label={label}
      className="w-full select-none overflow-hidden rounded-[14px] border border-border/70 bg-muted/[0.28] p-3 text-sm text-foreground shadow-[inset_0_1px_0_hsl(var(--background)/0.35)]"
    >
      <div className="flex min-h-8 items-center justify-between gap-3">
        <Shimmer active={active} className="min-w-0 truncate font-medium" role="status">
          {title}
        </Shimmer>
        {action}
      </div>
      {progress ? (
        <div
          role="progressbar"
          aria-label={label}
          aria-valuemin={0}
          aria-valuemax={progress.total}
          aria-valuenow={progress.done}
          className="mt-1.5 h-0.5 overflow-hidden rounded-full bg-foreground/10"
        >
          <div
            className="h-full rounded-full bg-foreground/60 transition-[width] duration-500 motion-reduce:transition-none"
            style={{ width: `${(progress.done / Math.max(1, progress.total)) * 100}%` }}
          />
        </div>
      ) : null}
      <div className="mt-3">{children}</div>
      {footer ? <div className="mt-3">{footer}</div> : null}
    </section>
  );
}

export function FlowAgentThumbnail({
  item,
  portrait = false,
}: {
  item: FlowAgentItem;
  portrait?: boolean;
}) {
  const { t } = useTranslation("nodeFlow");
  const video = useBrokenMedia(item.type === "video" ? item.result : null);
  const picture = useBrokenMedia(
    item.type === "video" ? item.reference : (item.result ?? item.reference),
  );
  if (item.state === "skipped")
    return (
      <span className="grid aspect-square w-full place-items-center rounded-[10px] border border-border border-dashed px-1 text-center text-[11px] leading-4 text-muted-foreground transition-colors group-enabled:group-hover:border-foreground/40">
        {t("flowAgent.item.missing")}
      </span>
    );
  const TypeIcon = item.state === "failed" ? WarningIcon : TYPE_ICONS[item.type ?? "image"];
  const settled = item.result !== null && item.state !== "active";
  const mediaClass = cn(
    "absolute inset-0 h-full w-full object-cover object-top",
    !settled && "opacity-25",
  );
  return (
    <span
      className={cn(
        "relative grid w-full place-items-center overflow-hidden border border-border/60 bg-background/60 text-muted-foreground transition-colors group-enabled:group-hover:border-foreground/40",
        portrait ? "aspect-[3/4] rounded-[8px]" : "aspect-square rounded-[10px]",
      )}
    >
      {video.src ? (
        <video
          muted
          playsInline
          preload="metadata"
          src={video.src}
          poster={picture.src}
          onError={video.onError}
          aria-hidden
          className={mediaClass}
        />
      ) : picture.src ? (
        <CdnImage
          src={picture.src}
          onError={picture.onError}
          alt=""
          loading="lazy"
          className={mediaClass}
        />
      ) : null}
      {settled && (video.src || picture.src) ? null : (
        <TypeIcon
          className={cn(
            "relative h-4 w-4",
            item.state === "active" && "animate-pulse text-foreground motion-reduce:animate-none",
            item.state === "failed" && "text-destructive",
          )}
        />
      )}
      {settled && !portrait && item.type === "video" && (video.src || picture.src) ? (
        <VideoCameraIcon
          weight="fill"
          className="absolute bottom-1 left-1 h-3 w-3 text-foreground drop-shadow-[0_1px_2px_rgba(0,0,0,0.8)]"
        />
      ) : null}
    </span>
  );
}

export function FlowAgentTile({
  item,
  label,
  compact = false,
  onLocate,
}: {
  item: FlowAgentItem;
  label?: string;
  compact?: boolean;
  onLocate?: (nodeId: string) => void;
}) {
  const { t } = useTranslation("nodeFlow");
  const TypeIcon = TYPE_ICONS[item.type ?? "image"];
  const reference = useBrokenMedia(item.reference);
  const title = item.title || t(`media.${item.type === "video" ? "video" : "image"}`);
  return (
    <button
      type="button"
      disabled={!item.type || !onLocate}
      title={title}
      aria-label={t("flowAgent.item.locate", {
        title,
        state: t(`flowAgent.item.${item.state}`),
      })}
      data-flow-agent-item={item.state}
      onClick={() => onLocate?.(item.nodeId)}
      className={cn(
        "group min-w-0 text-left transition-colors focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-ring",
        compact
          ? "inline-flex h-7 max-w-full items-center gap-1.5 rounded-full border border-border/60 bg-background/50 py-0.5 pr-2.5 pl-1.5 text-xs text-foreground enabled:hover:bg-accent"
          : "rounded-[10px]",
      )}
    >
      {compact ? (
        <>
          <span className="grid h-5 w-5 shrink-0 place-items-center overflow-hidden rounded-full text-muted-foreground">
            {reference.src ? (
              <CdnImage
                src={reference.src}
                onError={reference.onError}
                alt=""
                className="h-full w-full object-cover object-top"
              />
            ) : (
              <TypeIcon className="h-3.5 w-3.5" />
            )}
          </span>
          <span className="truncate">{label || title}</span>
        </>
      ) : (
        <>
          <FlowAgentThumbnail item={item} />
          <span className="mt-1 block max-h-8 overflow-hidden text-[11px] leading-4 text-muted-foreground wrap-anywhere group-enabled:group-hover:text-foreground">
            <Shimmer active={item.state === "active"}>{label || title}</Shimmer>
          </span>
        </>
      )}
    </button>
  );
}

export function FlowAgentSteps({
  document,
  items,
  compact = false,
  onLocate,
}: {
  document: NodeFlowDocument;
  items: readonly FlowAgentItem[];
  compact?: boolean;
  onLocate?: (nodeId: string) => void;
}) {
  const { t } = useTranslation("nodeFlow");
  const groups = groupFlowAgentItems(document, items);
  const labels = flowAgentLabels(items, compact ? 40 : 24);
  return (
    <ol className="space-y-3">
      {groups.map((group) => (
        <li key={group.kind}>
          <p className="mb-1.5 text-xs text-muted-foreground">
            {t(`flowAgent.groups.${group.kind}`)}
          </p>
          <div
            className={
              compact
                ? "flex flex-wrap gap-1.5"
                : "grid grid-cols-[repeat(auto-fill,minmax(68px,1fr))] gap-2"
            }
          >
            {group.items.map((item) => (
              <FlowAgentTile
                key={item.nodeId}
                item={item}
                label={labels.get(item)}
                compact={compact}
                onLocate={onLocate}
              />
            ))}
          </div>
        </li>
      ))}
    </ol>
  );
}

export function FlowAgentNote({
  alert = false,
  children,
}: {
  alert?: boolean;
  children: ReactNode;
}) {
  return (
    <p
      role={alert ? "alert" : undefined}
      className={cn("text-xs leading-5", alert ? "text-foreground" : "text-muted-foreground")}
    >
      {children}
    </p>
  );
}

export function useShortfallLabel(remaining?: number, available?: number) {
  const { t } = useTranslation("nodeFlow");
  const costLabel = useCostLabel();
  const shortfall = remaining !== undefined && available !== undefined ? remaining - available : 0;
  return shortfall > 0
    ? t("flowAgent.run.shortfall", { amount: costLabel(shortfall).replace(/(\.\d{2})0$/, "$1") })
    : t("flowAgent.run.balance");
}

export function FlowAgentBalanceCard({
  remaining,
  available,
  done = 0,
  total = 0,
  finished,
  onLocate,
  onRecharge,
  onCancel,
  paused = false,
  disabled = false,
}: {
  remaining?: number;
  available?: number;
  done?: number;
  total?: number;
  finished?: FlowAgentItem[];
  onLocate?: (id: string) => void;
  onRecharge: () => void;
  onCancel: () => void;
  paused?: boolean;
  disabled?: boolean;
}) {
  const { t } = useTranslation("nodeFlow");
  const label = useShortfallLabel(remaining, available);
  return (
    <section
      aria-label={label}
      className="w-full rounded-[14px] border border-border/70 bg-muted/[0.28] p-3 text-sm text-foreground"
    >
      {finished?.length ? (
        <div className="mb-2 flex gap-2 overflow-x-auto">
          {finished.map((item) => (
            <button
              type="button"
              key={item.nodeId}
              disabled={!onLocate || !item.type}
              aria-label={t("flowAgent.item.locate", {
                title: item.title,
                state: t("flowAgent.item.done"),
              })}
              className="group w-14 shrink-0 rounded-[10px] focus-visible:ring-2 focus-visible:ring-ring"
              onClick={() => onLocate?.(item.nodeId)}
            >
              <FlowAgentThumbnail item={item} />
            </button>
          ))}
          {done < total ? (
            <span className="size-14 shrink-0 rounded-[10px] border border-dashed border-border" />
          ) : null}
        </div>
      ) : null}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="min-w-0 flex-1 basis-36" role="status">
          <p className="font-medium">{label}</p>
          <FlowAgentNote>
            {done
              ? t("flowAgent.run.resumeAfterTopUp", { done, total })
              : t("flowAgent.run.startAfterTopUp")}
          </FlowAgentNote>
        </div>
        <FlowAgentCardButton primary onClick={onRecharge} disabled={disabled}>
          {t("flowAgent.run.topUp")}
        </FlowAgentCardButton>
      </div>
      <div className="mt-1 flex justify-end">
        <FlowAgentCardButton onClick={onCancel}>
          {t(paused ? "groupExecution.stop" : "flowAgent.run.dismiss")}
        </FlowAgentCardButton>
      </div>
    </section>
  );
}
