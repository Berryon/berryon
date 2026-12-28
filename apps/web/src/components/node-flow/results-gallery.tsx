import { CaretDownIcon } from "@phosphor-icons/react";
import type { NodeFlowNode } from "@repo/shared";
import { motion, useReducedMotion } from "framer-motion";
import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { OptimizedCdnImage } from "@/components/common/optimized-cdn-image";
import { Button } from "@/components/ui/button";
import { downloadFileWithFallback } from "@/lib/download-utils";
import { getNodeFlowRatioSize } from "@/lib/node-flow-node-size";
import {
  captureNodeFlowResultPreview,
  getNodeFlowDisplayMedia,
} from "@/lib/node-flow-result-preview";
import { getNodeFlowResultBatches, getNodeFlowResultCount } from "@/lib/node-flow-results";
import { cn } from "@/lib/utils";
import { useNodeFlowUI } from "./context";
import { FlowIcon } from "./flow-icons";
import { NODE_CORNER_BUTTON } from "./nodes-media";
import { FlowTooltip } from "./reference-tooltip";
import { type GalleryResult, useResultsGallery } from "./use-results-gallery";
import { nodeFlowWheelGuard } from "./wheel-guard";

const SCREEN_SIZED = {
  transform: "scale(var(--canvas-inv-zoom, 1))",
  transformOrigin: "top left",
};
const REVEALED =
  "pointer-events-none absolute top-2 flex items-center rounded-md bg-black/55 text-white opacity-0 transition-opacity group-focus-within/result:pointer-events-auto group-focus-within/result:opacity-100 group-hover/result:pointer-events-auto group-hover/result:opacity-100 [&_button:hover]:bg-white/15 [&_button:hover]:text-white [&_svg]:size-4";

interface GallerySize {
  width: number;
  height: number;
}

function ResultCard({
  node,
  item,
  index,
  open,
  size,
  disabled,
  displayUrl,
  onSelect,
}: {
  node: NodeFlowNode;
  item: GalleryResult;
  index: number;
  open: boolean;
  size: GallerySize;
  disabled: boolean;
  displayUrl: string | undefined;
  onSelect: (item: GalleryResult) => void;
}) {
  const { t } = useTranslation("nodeFlow");
  const ui = useNodeFlowUI();
  const reducedMotion = useReducedMotion();
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const columns = 2;
  const left = open ? (size.width + 16) * (index % columns) : 12 * (index + 1);
  const top = open ? -(size.height + 16) * Math.floor(index / columns) : 4 * (index + 1);
  const { width, height } = (open && getNodeFlowRatioSize(item.media)) || size;
  const option = t("results.option", { number: index + 1 });
  const select = () => {
    if (!disabled) onSelect(item);
  };
  return (
    <motion.div
      className={cn(
        "group/result nodrag nopan nowheel pointer-events-auto absolute overflow-hidden rounded-xl border border-border bg-muted",
        disabled ? "cursor-not-allowed opacity-70" : "cursor-pointer",
      )}
      role="group"
      aria-label={option}
      data-open={open}
      style={{
        width,
        height,
        zIndex: open ? 10 : -(index + 1),
        scale: open ? 1 : 1 - ((index + 1) * 0.14) / 4,
      }}
      animate={{ left, top, rotate: open ? 0 : 5 * (index + 1) }}
      transition={
        reducedMotion
          ? { duration: 0 }
          : { type: "spring", damping: 18, stiffness: 280, delay: open ? index * 0.03 : 0 }
      }
      onPointerDown={(event) => event.stopPropagation()}
      onClick={(event) => event.stopPropagation()}
      onDoubleClick={(event) => event.stopPropagation()}
    >
      <Button
        type="button"
        variant="ghost"
        className="absolute inset-0 block h-full w-full cursor-[inherit] rounded-xl p-0 hover:bg-transparent focus-visible:ring-2 focus-visible:ring-foreground focus-visible:ring-inset"
        aria-label={t("results.select", { number: index + 1 })}
        aria-current={displayUrl === item.media.url ? "true" : undefined}
        tabIndex={open ? 0 : -1}
        disabled={disabled || (open && failed)}
        onClick={select}
      >
        {open && node.type === "image" && (
          <OptimizedCdnImage
            key={attempt}
            className="block h-full w-full object-cover"
            src={item.media.url}
            preset="previewCard"
            alt=""
            aria-hidden="true"
            loading="lazy"
            draggable={false}
            onError={() => setFailed(true)}
          />
        )}
        {open && node.type === "video" && (
          <video
            key={attempt}
            className="block h-full w-full object-cover"
            src={item.media.url}
            muted
            loop
            autoPlay
            playsInline
            preload="metadata"
            aria-label={option}
            tabIndex={-1}
            onError={() => setFailed(true)}
          >
            <track kind="captions" />
          </video>
        )}
      </Button>
      {open && failed && (
        <div
          className="absolute inset-0 z-10 flex flex-col items-center justify-center gap-2 bg-background/80 p-4 text-center text-xs"
          role="status"
        >
          <span>{t("results.previewFailed")}</span>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => {
              setFailed(false);
              setAttempt((value) => value + 1);
            }}
          >
            {t("results.retry")}
          </Button>
        </div>
      )}
      {open && !failed && (
        <>
          <div
            className={cn(
              REVEALED,
              "left-2 [&_button]:size-8 [&_button]:rounded-md [&_button]:p-0",
            )}
            style={SCREEN_SIZED}
          >
            <FlowTooltip label={t("saveResult")}>
              <Button
                type="button"
                variant="ghost"
                size="icon"
                disabled={disabled}
                aria-label={t("saveResult")}
                onClick={() => ui.onSaveResult(item.media.id)}
              >
                <FlowIcon name="results-save" />
              </Button>
            </FlowTooltip>
            <FlowTooltip label={t("results.apply")}>
              <Button
                type="button"
                variant="ghost"
                size="icon"
                disabled={disabled}
                aria-label={t("results.apply")}
                onClick={() => ui.onApplyResult(node.id, item.runId, item.media.id)}
              >
                <FlowIcon name="results-copy" />
              </Button>
            </FlowTooltip>
            <FlowTooltip label={t("p1.tools.download")}>
              <Button
                type="button"
                variant="ghost"
                size="icon"
                aria-label={t("p1.tools.download")}
                disabled={disabled}
                onClick={() => {
                  void downloadFileWithFallback(
                    item.media.url,
                    `${node.title || node.id}-${index + 1}`,
                  );
                }}
              >
                <FlowIcon name="results-download" />
              </Button>
            </FlowTooltip>
          </div>
          <div
            className={cn(REVEALED, "right-2")}
            style={{ ...SCREEN_SIZED, transformOrigin: "top right" }}
          >
            <Button
              type="button"
              variant="ghost"
              className="h-8 rounded-md px-2.5 text-xs"
              disabled={disabled}
              onClick={select}
            >
              {t(node.type === "video" ? "results.setPrimaryVideo" : "results.setPrimaryImage")}
            </Button>
          </div>
        </>
      )}
    </motion.div>
  );
}

/** Batch browsing previews media without committing the node's prompt or generation settings. */
export function NodeFlowResultsGallery({
  node,
  selected,
  disabled,
  size,
}: {
  node: NodeFlowNode;
  selected: boolean;
  disabled: boolean;
  size: GallerySize;
}) {
  const { t } = useTranslation("nodeFlow");
  const ui = useNodeFlowUI();
  const open = ui.openResultsNodeId === node.id;
  const batches = [...getNodeFlowResultBatches(ui.document, node.id)].reverse();
  const count = getNodeFlowResultCount(ui.document, node.id);
  const displayMedia = getNodeFlowDisplayMedia(ui.document, node);
  const { batchIndex, goToBatch, select } = useResultsGallery({
    node,
    open,
    batches,
    displayMedia,
    captureSnapshot: captureNodeFlowResultPreview,
    onOpenResults: ui.onOpenResults,
    onPreviewResult: ui.onPreviewResult,
    onRestoreResultPreview: ui.onRestoreResultPreview,
    onSelectResult: ui.onSelectResult,
  });
  const batch =
    batches[batchIndex] ??
    batches.find((item) => item.media.some((media) => media.url === displayMedia?.url)) ??
    batches[0];
  useEffect(() => {
    if (open && (disabled || count < 2 || !batch)) ui.onOpenResults(null);
  }, [batch, count, disabled, open, ui.onOpenResults]);
  if (!batch || count < 2 || (!selected && !open)) return null;
  const seen = new Set<string>();
  const closed = batches
    .flatMap((group) =>
      group.media.flatMap((media) => {
        if (seen.has(media.id) || media.url === displayMedia?.url) return [];
        seen.add(media.id);
        return [{ runId: group.runId, media }];
      }),
    )
    .slice(0, 3);
  const items = open ? batch.media.map((media) => ({ runId: batch.runId, media })) : closed;
  const rows = Math.ceil(batch.media.length / 2);
  const columns = Math.min(batch.media.length, 2);
  return (
    <section
      data-results-gallery
      className="nodrag nopan nowheel pointer-events-none absolute inset-0 overflow-visible"
      ref={nodeFlowWheelGuard}
      aria-label={t("results.label")}
    >
      {selected && (
        <Button
          type="button"
          variant="ghost"
          className={`${NODE_CORNER_BUTTON} pointer-events-auto top-2 right-2 gap-1 tabular-nums`}
          style={{ ...SCREEN_SIZED, transformOrigin: "top right" }}
          aria-label={t(open ? "results.collapse" : "results.expand", { count })}
          aria-expanded={open}
          aria-controls={`nf-results-${node.id}`}
          disabled={disabled}
          onPointerDown={(event) => event.stopPropagation()}
          onClick={(event) => {
            event.stopPropagation();
            ui.onOpenResults(open ? null : node.id);
          }}
        >
          <span>{count >= 50 ? "50+" : count}</span>
          <CaretDownIcon
            className={cn(
              "transition-transform motion-reduce:transition-none",
              open && "rotate-180",
            )}
            aria-hidden
          />
        </Button>
      )}
      <div
        id={`nf-results-${node.id}`}
        className="pointer-events-none absolute inset-0 overflow-visible"
      >
        {items.map((item, index) => (
          <ResultCard
            key={`${item.runId}:${item.media.id}`}
            node={node}
            item={item}
            index={index}
            open={open}
            size={size}
            disabled={disabled}
            displayUrl={displayMedia?.url}
            onSelect={(item) => {
              if (!disabled) select(item);
            }}
          />
        ))}
      </div>
      {open && batches.length > 1 && (
        <div
          className="pointer-events-auto absolute z-20 flex max-w-full flex-wrap items-center gap-2"
          style={{ left: 0, top: size.height + 16 }}
        >
          {batches.map((group, index) => (
            <Button
              key={group.runId}
              type="button"
              variant="ghost"
              className="h-2 w-6 shrink-0 rounded-full bg-foreground/30 p-0 hover:bg-foreground/60 aria-pressed:w-10 aria-pressed:bg-foreground"
              aria-label={t("results.batch", { number: index + 1 })}
              aria-pressed={index === batchIndex}
              disabled={disabled}
              onPointerDown={(event) => event.stopPropagation()}
              onClick={(event) => {
                event.stopPropagation();
                if (!disabled) goToBatch(index);
              }}
            />
          ))}
        </div>
      )}
      {open && (
        <div
          className="pointer-events-auto absolute z-[5] rounded-3xl bg-background/80 backdrop-blur-xs"
          aria-hidden="true"
          style={{
            left: -72,
            top: -(rows - 1) * (size.height + 16) - 32,
            width: columns * size.width + (columns - 1) * 16 + 144,
            height: rows * size.height + (rows - 1) * 16 + 80,
          }}
          onPointerDown={(event) => event.stopPropagation()}
          onClick={(event) => event.stopPropagation()}
        />
      )}
    </section>
  );
}
