import type { NodeFlowDocument, NodeFlowNode, NodeFlowStack } from "@repo/shared";
import { useReactFlow, useStore, useViewport } from "@xyflow/react";
import { type CSSProperties, Fragment, useEffect, useMemo, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { CdnImage } from "@/components/common/cdn-image";
import { Button } from "@/components/ui/button";
import { getNodeFlowDownloadTargets } from "@/lib/node-flow-download";
import { getNodeFlowSaveTargets } from "@/lib/node-flow-save-targets";
import type { NodeFlowStackDropBlockReason } from "@/lib/node-flow-stack-drag";
import {
  NODE_FLOW_STACK_DROP_HINT_HEIGHT,
  NODE_FLOW_STACK_GALLERY_WIDTH,
  resolveNodeFlowStackDropHintPosition,
  resolveNodeFlowStackGalleryPosition,
} from "@/lib/node-flow-stack-gallery-layout";
import {
  NODE_FLOW_STACK_CARD_HEIGHT,
  NODE_FLOW_STACK_CARD_WIDTH,
  type NodeFlowStackProxyRect,
  planNodeFlowStackProxyEdges,
} from "@/lib/node-flow-stack-proxy";
import { getNodeFlowCollapsedMemberIds, getNodeFlowStackFrames } from "@/lib/node-flow-stacks";
import { nodeFlowVideoThumbnailUrl } from "@/lib/node-flow-video-thumbnail";
import { cn } from "@/lib/utils";
import { type NodeFlowUIContextValue, useNodeFlowUI } from "./context";
import { FlowIcon, type FlowIconName } from "./flow-icons";
import { FlowTooltip } from "./reference-tooltip";
import { useNodeFlowDownload } from "./use-node-flow-download";

// Gallery height estimate for the first paint (before ResizeObserver measures the real panel).
const GALLERY_ESTIMATED_CHROME = 85;
const GALLERY_ESTIMATED_MEMBER = 44;
// First-paint estimate only; the real cap comes from the panel max-height (58vh/440px).
const GALLERY_MAX_HEIGHT = 440;

const DROP_HINT_GAP = 8;
const CARD_LABEL = {
  fontSize: "min(max(13px, calc(11px * var(--canvas-inv-zoom, 1))), 20px)",
  lineHeight: 1.3,
};
const SURFACE =
  "pointer-events-auto absolute border border-border bg-popover text-popover-foreground outline-none focus-visible:ring-2 focus-visible:ring-ring data-[drop-invalid]:border-destructive data-[drop-target]:border-foreground/70";
const THUMB =
  "grid size-11 shrink-0 place-items-center overflow-hidden rounded-[8px] bg-muted text-muted-foreground [&>svg]:size-4";

const DROP_REASON_KEYS = {
  outside: "stack.dropBlockedOutside",
  stacked: "stack.dropBlockedStacked",
  grouped: "stack.dropBlockedGrouped",
  full: "stack.dropBlockedFull",
} as const satisfies Record<NodeFlowStackDropBlockReason, string>;

const MEMBER_ICONS = {
  image: "image-title",
  video: "node-video",
  text: "node-text",
  audio: "audio-node",
  playlist: "playlist",
} as const satisfies Record<NodeFlowNode["type"], FlowIconName>;

function StackMemberThumb({ node, className }: { node: NodeFlowNode; className?: string }) {
  if (node.type === "image" && node.media?.url) {
    return (
      <span className={cn(THUMB, className)}>
        <CdnImage
          className="h-full w-full object-cover"
          src={node.media.url}
          alt=""
          draggable={false}
          loading="lazy"
        />
      </span>
    );
  }
  if (node.type === "video" && node.media?.url) {
    return (
      <span className={cn(THUMB, className)}>
        <video
          className="pointer-events-none h-full w-full object-cover"
          src={nodeFlowVideoThumbnailUrl(node.media.url)}
          muted
          playsInline
          preload="metadata"
          disablePictureInPicture
          draggable={false}
          aria-hidden
        />
      </span>
    );
  }
  return (
    <span className={cn(THUMB, className)} aria-hidden>
      <FlowIcon name={MEMBER_ICONS[node.type]} />
    </span>
  );
}

/**
 * Display-only proxy edges for collapsed stacks. Mounted only while a collapsed stack exists, so
 * ordinary node drags never re-render the stack cards; the subtree itself follows the live node
 * rects to keep the proxies attached while external nodes move.
 */
function StackProxyEdges({
  document,
  collapsedMemberIds,
  showEdges,
}: {
  document: NodeFlowDocument;
  collapsedMemberIds: ReadonlySet<string>;
  showEdges: boolean;
}) {
  const displayNodes = useStore((state) => state.nodes);
  const proxyEdges = useMemo(() => {
    if (!showEdges || collapsedMemberIds.size === 0) return [];
    const nodeRects = new Map<string, NodeFlowStackProxyRect>();
    for (const node of displayNodes) {
      const width = node.measured?.width ?? node.width ?? node.initialWidth;
      const height = node.measured?.height ?? node.height ?? node.initialHeight;
      if (typeof width !== "number" || typeof height !== "number") continue;
      nodeRects.set(node.id, { x: node.position.x, y: node.position.y, width, height });
    }
    return planNodeFlowStackProxyEdges(document, { collapsedMemberIds, nodeRects });
  }, [collapsedMemberIds, displayNodes, document, showEdges]);
  if (proxyEdges.length === 0) return null;
  return (
    <svg
      className="pointer-events-none absolute inset-0 h-full w-full overflow-visible"
      aria-hidden
    >
      {proxyEdges.map((proxy) => (
        <path
          key={proxy.edgeId}
          d={proxy.path}
          data-edge-id={proxy.edgeId}
          className="fill-none stroke-foreground"
          style={{ strokeWidth: "calc(1.5px * var(--canvas-inv-zoom, 1))", strokeOpacity: 0.2 }}
        />
      ))}
    </svg>
  );
}

function dropHintText(
  t: (key: string, options?: { count?: number }) => string,
  feedback: NonNullable<NodeFlowUIContextValue["stackDropFeedback"]>,
): string {
  if (feedback.eligible) return t("stack.dropValidCount", { count: feedback.acceptedCount });
  return feedback.reason ? t(DROP_REASON_KEYS[feedback.reason]) : t("stack.dropInvalid");
}

/** Rough flow-unit width so a hint near the right edge can slide left; the CSS width is intrinsic. */
function estimateDropHintWidth(text: string): number {
  let width = 18;
  for (const char of text) {
    width += /[\u3000-\u9fff\uff00-\uffef]/.test(char) ? 12 : 6.5;
  }
  return Math.min(360, Math.round(width));
}

/**
 * Stack cards (OR08/OR09) collapse to their bounds or expand to a gallery with add/remove.
 * Unstack, collapse and membership changes each commit once via the frozen UI callbacks.
 * Member selection is local to React Flow.
 */
export function NodeFlowStackCards({ showEdges = true }: { showEdges?: boolean }) {
  const { t } = useTranslation("nodeFlow");
  const ui = useNodeFlowUI();
  const { downloading, download: downloadStack } = useNodeFlowDownload();
  const { x, y, zoom } = useViewport();
  const flow = useReactFlow();
  const canvasWidth = useStore((state) => state.width);
  const canvasHeight = useStore((state) => state.height);
  const frames = useMemo(
    () => getNodeFlowStackFrames(ui.previewDocument ?? ui.document),
    [ui.document, ui.previewDocument],
  );
  const dropFeedback = ui.stackDropFeedback ?? null;
  const galleryRefs = useRef(new Map<string, HTMLElement>());
  const galleryRefCallbacks = useRef(new Map<string, (element: HTMLElement | null) => void>());
  const galleryObserver = useRef<ResizeObserver | null>(null);
  const [galleryHeights, setGalleryHeights] = useState<ReadonlyMap<string, number>>(
    () => new Map(),
  );
  const nodesById = useMemo(
    () => new Map(ui.document.nodes.map((node) => [node.id, node])),
    [ui.document.nodes],
  );
  // React Flow keeps selection in its own store; a primitive selector avoids re-rendering on
  // every node drag while still reacting to selection changes.
  const selectedNodeIdsValue = useStore((state) =>
    state.nodes
      .filter((node) => node.selected)
      .map((node) => node.id)
      .join("|"),
  );
  const selectedNodeIds = useMemo(
    () => new Set(selectedNodeIdsValue ? selectedNodeIdsValue.split("|") : []),
    [selectedNodeIdsValue],
  );
  // The page derives the React Flow `hidden` props from the same helper, so the collapsed display
  // state is a render input instead of an imperative store mutation.
  const collapsedMemberIds = useMemo(
    () => getNodeFlowCollapsedMemberIds(ui.document),
    [ui.document],
  );
  // Measure the rendered gallery height (screen pixels) so the OR09 viewport clamp uses the real
  // panel size instead of the CSS max-height. The observer lives for the component lifetime and the
  // gallery ref callback starts/stops observing as panels mount and unmount.
  useEffect(() => {
    if (typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver((entries) => {
      setGalleryHeights((current) => {
        let changed = false;
        const next = new Map(current);
        for (const entry of entries) {
          const element = entry.target as HTMLElement;
          const stackId = element.dataset.stackId;
          if (!stackId) continue;
          // ResizeObserver reports unscaled layout pixels; the layer transform does not affect it,
          // so this is the panel height at its screen size. Prefer the border box so the 1px
          // border is included in the clamp.
          const height = entry.borderBoxSize?.[0]?.blockSize ?? entry.contentRect.height;
          if (!Number.isFinite(height) || height <= 1) continue;
          const previous = next.get(stackId);
          if (previous === undefined || Math.abs(previous - height) > 0.5) {
            next.set(stackId, height);
            changed = true;
          }
        }
        return changed ? next : current;
      });
    });
    galleryObserver.current = observer;
    for (const element of galleryRefs.current.values()) observer.observe(element);
    return () => {
      observer.disconnect();
      galleryObserver.current = null;
    };
  }, []);

  if (frames.length === 0) return null;

  const scale = Math.min(4, 1 / zoom);
  const stackTitle = (stack: NodeFlowStack) =>
    stack.title?.trim() ? stack.title : t("stack.title");

  const selectMember = (nodeId: string) => {
    if (ui.disabled) return;
    // The editor owns the controlled node selection state; the store-only path below is only a
    // fallback for non-controlled contexts (the app provider always supplies the callback).
    if (ui.onSelectStackMember) {
      ui.onSelectStackMember(nodeId);
      return;
    }
    flow.setNodes((nodes) => nodes.map((node) => ({ ...node, selected: node.id === nodeId })));
  };

  // One stable ref callback per stack keeps React from detaching/attaching the observed element on
  // every render (the observer only needs mount/unmount signals).
  const galleryRef = (stackId: string) => {
    const cached = galleryRefCallbacks.current.get(stackId);
    if (cached) return cached;
    const callback = (element: HTMLElement | null) => {
      const previous = galleryRefs.current.get(stackId);
      if (previous && previous !== element) galleryObserver.current?.unobserve(previous);
      if (element) {
        galleryRefs.current.set(stackId, element);
        galleryObserver.current?.observe(element);
        return;
      }
      galleryRefs.current.delete(stackId);
      galleryRefCallbacks.current.delete(stackId);
    };
    galleryRefCallbacks.current.set(stackId, callback);
    return callback;
  };

  return (
    <div
      className="pointer-events-none absolute inset-0 z-[6] origin-top-left"
      style={
        {
          transform: `translate(${x}px, ${y}px) scale(${zoom})`,
          "--canvas-inv-zoom": scale,
        } as CSSProperties
      }
      data-stack-count={frames.length}
    >
      {collapsedMemberIds.size > 0 ? (
        <StackProxyEdges
          document={ui.document}
          collapsedMemberIds={collapsedMemberIds}
          showEdges={showEdges}
        />
      ) : null}
      {frames.map((frame) => {
        const { stack, bounds } = frame;
        const title = stackTitle(stack);
        const memberNodes = stack.nodeIds
          .map((nodeId) => nodesById.get(nodeId))
          .filter((node): node is NodeFlowNode => Boolean(node));
        const collapsed = stack.collapsed !== false;
        const feedback = dropFeedback?.stackId === stack.id ? dropFeedback : null;
        const feedbackHintId = feedback ? `nf-stack-drop-hint-${stack.id}` : undefined;
        const feedbackReason = feedback?.reason ?? undefined;
        if (collapsed) {
          const hintText = feedback ? dropHintText(t, feedback) : null;
          const hintPosition = hintText
            ? resolveNodeFlowStackDropHintPosition({
                left: bounds.x,
                top: bounds.y,
                bottom: bounds.y + NODE_FLOW_STACK_CARD_HEIGHT,
                hintHeight: NODE_FLOW_STACK_DROP_HINT_HEIGHT,
                hintWidth: estimateDropHintWidth(hintText),
                gap: DROP_HINT_GAP,
                viewport: { x, y, zoom },
                viewportSize: { width: canvasWidth, height: canvasHeight },
              })
            : null;
          return (
            <Fragment key={stack.id}>
              <button
                type="button"
                className={cn(
                  SURFACE,
                  "flex cursor-pointer flex-col gap-1.5 rounded-2xl p-3 text-left hover:border-foreground/30 disabled:cursor-default disabled:opacity-60",
                )}
                style={{
                  left: bounds.x,
                  top: bounds.y,
                  width: NODE_FLOW_STACK_CARD_WIDTH,
                  height: NODE_FLOW_STACK_CARD_HEIGHT,
                }}
                data-drop-target={feedback?.eligible || undefined}
                data-drop-invalid={feedback && !feedback.eligible ? true : undefined}
                data-drop-reason={feedbackReason}
                data-drop-count={feedback?.eligible ? feedback.acceptedCount : undefined}
                aria-describedby={feedbackHintId}
                title={t("stack.expand")}
                aria-label={`${title} · ${t("stack.expand")}`}
                disabled={ui.disabled || !ui.onToggleStackCollapsed}
                onPointerDown={(event) => event.stopPropagation()}
                onClick={(event) => {
                  event.stopPropagation();
                  ui.onToggleStackCollapsed?.(stack.id);
                }}
              >
                <span className="flex items-baseline gap-2">
                  <span className="min-w-0 flex-1 truncate font-medium" style={CARD_LABEL}>
                    {title}
                  </span>
                  <span className="shrink-0 text-muted-foreground" style={CARD_LABEL}>
                    {t("stack.memberCount", { count: stack.nodeIds.length })}
                  </span>
                </span>
                <span className="mt-auto flex gap-1.5">
                  {memberNodes.slice(0, 3).map((node) => (
                    <StackMemberThumb key={node.id} node={node} />
                  ))}
                  {memberNodes.length > 3 && (
                    <span className={cn(THUMB, "text-xs")} aria-hidden>
                      +{memberNodes.length - 3}
                    </span>
                  )}
                </span>
              </button>
              {hintText && hintPosition ? (
                <span
                  id={feedbackHintId}
                  className="pointer-events-none absolute z-[8] whitespace-nowrap rounded-lg border border-border bg-popover px-2 py-1 text-[11px] leading-[14px] data-[invalid]:text-destructive"
                  data-invalid={!feedback?.eligible || undefined}
                  data-above={hintPosition.above || undefined}
                  style={{ left: hintPosition.x, top: hintPosition.y }}
                  role="status"
                >
                  {hintText}
                </span>
              ) : null}
            </Fragment>
          );
        }
        const addCount = [...selectedNodeIds].filter(
          (nodeId) => !stack.nodeIds.includes(nodeId),
        ).length;
        const removeCount = [...selectedNodeIds].filter((nodeId) =>
          stack.nodeIds.includes(nodeId),
        ).length;
        const canAdd = !ui.disabled && !!ui.onAddStackMembers && addCount > 0;
        const canRemove = !ui.disabled && !!ui.onRemoveStackMembers && removeCount > 0;
        const saveCount = getNodeFlowSaveTargets(ui.document, stack.nodeIds).length;
        const downloadCount = getNodeFlowDownloadTargets(ui.document, stack.nodeIds).length;
        const measuredGalleryHeight = galleryHeights.get(stack.id);
        // The CSS max-height owns the real cap; a measured panel is used as-is. Only
        // the first paint needs the estimate below.
        const galleryHeight =
          scale *
          (measuredGalleryHeight !== undefined && measuredGalleryHeight > 1
            ? measuredGalleryHeight
            : Math.min(
                GALLERY_MAX_HEIGHT,
                GALLERY_ESTIMATED_CHROME + memberNodes.length * GALLERY_ESTIMATED_MEMBER,
              ));
        const galleryLayout = resolveNodeFlowStackGalleryPosition({
          bounds,
          viewport: { x, y, zoom },
          viewportSize: { width: canvasWidth, height: canvasHeight },
          gallery: { width: NODE_FLOW_STACK_GALLERY_WIDTH * scale, height: galleryHeight },
        });
        const hintText = feedback ? dropHintText(t, feedback) : null;
        const hintPosition = hintText
          ? resolveNodeFlowStackDropHintPosition({
              left: galleryLayout.x,
              top: galleryLayout.y,
              bottom: galleryLayout.y + galleryHeight,
              hintHeight: NODE_FLOW_STACK_DROP_HINT_HEIGHT,
              hintWidth: estimateDropHintWidth(hintText),
              gap: DROP_HINT_GAP,
              viewport: { x, y, zoom },
              viewportSize: { width: canvasWidth, height: canvasHeight },
            })
          : null;
        return (
          <Fragment key={stack.id}>
            {/* biome-ignore lint/a11y/useKeyWithClickEvents: the gallery only isolates pointer/click events from the canvas; every interactive control inside is a real button. */}
            <section
              ref={galleryRef(stack.id)}
              className={cn(SURFACE, "flex max-h-[min(58vh,440px)] w-80 flex-col rounded-2xl")}
              style={{
                left: galleryLayout.x,
                top: galleryLayout.y,
                transform: "scale(var(--canvas-inv-zoom, 1))",
                transformOrigin: "top left",
              }}
              data-stack-id={stack.id}
              data-drop-target={feedback?.eligible || undefined}
              data-drop-invalid={feedback && !feedback.eligible ? true : undefined}
              data-drop-reason={feedback?.reason ?? undefined}
              data-drop-count={feedback?.eligible ? feedback.acceptedCount : undefined}
              aria-describedby={feedbackHintId}
              data-clamped-x={galleryLayout.clampedX || undefined}
              data-clamped-y={galleryLayout.clampedY || undefined}
              aria-label={t("stack.galleryTitle")}
              onPointerDown={(event) => event.stopPropagation()}
              onClick={(event) => event.stopPropagation()}
            >
              <header className="flex items-center gap-1 border-border border-b py-1.5 pr-1.5 pl-3">
                <span className="min-w-0 truncate font-medium text-sm" title={title}>
                  {title}
                </span>
                <span className="mr-auto ml-1 shrink-0 text-muted-foreground text-xs">
                  {t("stack.memberCount", { count: stack.nodeIds.length })}
                </span>
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  className="h-7 shrink-0 px-2 text-xs"
                  disabled={ui.disabled || !ui.onToggleStackCollapsed}
                  onPointerDown={(event) => event.stopPropagation()}
                  onClick={(event) => {
                    event.stopPropagation();
                    ui.onToggleStackCollapsed?.(stack.id);
                  }}
                >
                  {t("stack.collapse")}
                </Button>
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  className="h-7 shrink-0 px-2 text-xs"
                  disabled={ui.disabled || !ui.onUnstack}
                  onPointerDown={(event) => event.stopPropagation()}
                  onClick={(event) => {
                    event.stopPropagation();
                    ui.onUnstack?.(stack.id);
                  }}
                >
                  {t("stack.unstack")}
                </Button>
              </header>
              <div className="flex min-h-0 flex-col gap-0.5 overflow-y-auto overscroll-contain p-1.5">
                {memberNodes.length === 0 ? (
                  <p className="px-2 py-3 text-center text-muted-foreground text-xs">
                    {t("stack.noMembers")}
                  </p>
                ) : (
                  memberNodes.map((node) => {
                    const selected = selectedNodeIds.has(node.id);
                    return (
                      <button
                        key={node.id}
                        type="button"
                        className="flex items-center gap-2 rounded-lg p-1.5 text-left hover:bg-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-60 data-[selected]:bg-accent"
                        data-selected={selected || undefined}
                        aria-current={selected ? "true" : undefined}
                        disabled={ui.disabled}
                        onPointerDown={(event) => event.stopPropagation()}
                        onClick={(event) => {
                          event.stopPropagation();
                          selectMember(node.id);
                        }}
                      >
                        <StackMemberThumb node={node} className="size-8" />
                        <span className="min-w-0 flex-1 truncate text-xs">
                          {node.title || t(`media.${node.type}`)}
                        </span>
                      </button>
                    );
                  })
                )}
              </div>
              <footer className="flex items-center gap-1 border-border border-t p-1.5">
                {canAdd && (
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    className="h-7 min-w-0 shrink truncate px-2 text-xs"
                    title={t("stack.addMembers")}
                    onPointerDown={(event) => event.stopPropagation()}
                    onClick={(event) => {
                      event.stopPropagation();
                      ui.onAddStackMembers?.(stack.id);
                    }}
                  >
                    {t("stack.addMembers")}
                  </Button>
                )}
                {canRemove && (
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    className="h-7 min-w-0 shrink truncate px-2 text-xs"
                    title={t("stack.removeMembers")}
                    onPointerDown={(event) => event.stopPropagation()}
                    onClick={(event) => {
                      event.stopPropagation();
                      ui.onRemoveStackMembers?.(stack.id);
                    }}
                  >
                    {t("stack.removeMembers")}
                  </Button>
                )}
                <span className="ml-auto" />
                <FlowTooltip label={t("selection.save")}>
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    className="size-7 shrink-0 [&_svg]:size-4"
                    aria-label={t("selection.save")}
                    disabled={ui.disabled || !ui.onSaveNodes || saveCount === 0}
                    onPointerDown={(event) => event.stopPropagation()}
                    onClick={(event) => {
                      event.stopPropagation();
                      ui.onSaveNodes(stack.nodeIds);
                    }}
                  >
                    <FlowIcon name="selection-save" />
                  </Button>
                </FlowTooltip>
                <FlowTooltip
                  label={downloading ? t("selection.downloading") : t("selection.download")}
                >
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    className="size-7 shrink-0 [&_svg]:size-4"
                    aria-label={downloading ? t("selection.downloading") : t("selection.download")}
                    disabled={ui.disabled || downloading || downloadCount === 0}
                    aria-busy={downloading || undefined}
                    onPointerDown={(event) => event.stopPropagation()}
                    onClick={(event) => {
                      event.stopPropagation();
                      void downloadStack(stack.nodeIds);
                    }}
                  >
                    <FlowIcon name="toolbar-download" />
                  </Button>
                </FlowTooltip>
              </footer>
            </section>
            {hintText && hintPosition ? (
              <span
                id={feedbackHintId}
                className="pointer-events-none absolute z-[8] whitespace-nowrap rounded-lg border border-border bg-popover px-2 py-1 text-[11px] leading-[14px] data-[invalid]:text-destructive"
                data-invalid={!feedback?.eligible || undefined}
                data-above={hintPosition.above || undefined}
                style={{ left: hintPosition.x, top: hintPosition.y }}
                role="status"
              >
                {hintText}
              </span>
            ) : null}
          </Fragment>
        );
      })}
    </div>
  );
}
