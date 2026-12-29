import {
  CheckCircleIcon,
  CrosshairIcon,
  CursorClickIcon,
  ImageIcon,
  SparkleIcon,
  VideoCameraIcon,
  WarningIcon,
} from "@phosphor-icons/react";
import type {
  AgentCanvasChangeEvent,
  AgentErrorEvent,
  AgentEvent,
  AgentMediaResultEvent,
  AgentToolStatusEvent,
} from "@repo/shared";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";
import type { Editor, TLShape } from "tldraw";
import { BerryOrbit } from "@/components/common/berryon-loader";
import { CdnImage } from "@/components/common/cdn-image";
import { AddApiKeyButton } from "@/components/settings/add-api-key-button";
import { isActiveGenerationLimitError } from "@/lib/active-generation-limit";
import { getApiKeyCopy, getApiKeyNeed } from "@/lib/api-keys";
import { readGenerationBinding } from "@/lib/generation-binding";
import { resolveGenerationErrorMessage } from "@/lib/generation-preparation-error";
import { useAgentStore } from "@/stores/use-agent-store";
import { type AgentEventDisplayItem, getAgentEventDisplayItems } from "./agent-event-display";
import { AgentGenerationLimitNotice } from "./agent-generation-limit-notice";

interface AgentEventCardsProps {
  events: AgentEvent[];
  onAddMediaToCanvas?: (event: AgentMediaResultEvent) => void;
  onRetry?: (event: AgentErrorEvent | AgentToolStatusEvent) => void;
}

function EventCard({
  children,
  icon,
  title,
}: {
  children?: React.ReactNode;
  icon: React.ReactNode;
  title: string;
}) {
  return (
    <div className="rounded-[12px] border border-border/70 bg-muted/42 p-3 text-sm text-foreground">
      <div className="flex items-center gap-2">
        <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-background/70 text-muted-foreground shadow-[inset_0_0_0_1px_hsl(var(--border)/0.64)]">
          {icon}
        </span>
        <span className="min-w-0 whitespace-normal wrap-break-word font-medium leading-5">
          {title}
        </span>
      </div>
      {children ? (
        <div className="mt-2 text-xs leading-relaxed text-muted-foreground">{children}</div>
      ) : null}
    </div>
  );
}

const TOOL_NAME_LABEL_KEYS: Record<string, string> = {
  search_tools: "agent.tools.searchTools",
  skill: "agent.tools.loadSkill",
  skill_read: "agent.tools.readSkillFile",
  skill_search: "agent.tools.searchSkills",
  decompose_image: "agent.tools.decomposeImage",
  generate_image: "agent.tools.generateImage",
  generate_video: "agent.tools.generateVideo",
  create_character: "agent.tools.createCharacter",
  create_script: "agent.tools.createScript",
  update_script: "agent.tools.updateScript",
  move_shape: "agent.tools.moveShape",
  delete_shape: "agent.tools.deleteShape",
  select_shape: "agent.tools.selectShape",
  arrange_shapes: "agent.tools.arrangeShapes",
};

export function getToolLabel(
  toolName: string,
  labelKey: string | undefined,
  t: (key: string, options?: Record<string, unknown>) => string,
) {
  const normalizedLabelKey = normalizeCanvasLabelKey(labelKey);
  if (normalizedLabelKey) {
    const translated = t(normalizedLabelKey, { defaultValue: "" });
    if (translated) return translated;
  }

  const knownLabelKey = TOOL_NAME_LABEL_KEYS[toolName];
  if (knownLabelKey) return t(knownLabelKey);

  return humanizeToolName(toolName);
}

function normalizeCanvasLabelKey(labelKey: string | undefined): string | undefined {
  if (!labelKey) return undefined;
  return labelKey.startsWith("canvas.") ? labelKey.slice("canvas.".length) : labelKey;
}

function humanizeToolName(toolName: string) {
  return toolName
    .split("_")
    .filter(Boolean)
    .map((part) => `${part.charAt(0).toUpperCase()}${part.slice(1)}`)
    .join(" ");
}

function resolveToolStatusErrorMessage(
  payload: AgentToolStatusEvent["payload"],
  t: (key: string, options?: Record<string, unknown>) => string,
): string | undefined {
  if (!payload.error && !payload.errorCode) return undefined;
  if (payload.errorCode) {
    const resolved = resolveGenerationErrorMessage(payload.errorCode, {
      translate: (canvasSubKey, defaultValue) => t(canvasSubKey, { defaultValue }),
    });
    if (resolved) return resolved;
  }
  if (payload.error === "errors.provider.contentPolicy") {
    return t("errors.generation.contentPolicy");
  }
  if (payload.taskId) {
    return t("errors.generation.failed");
  }
  return payload.error;
}

function ToolStatusCard({
  event,
  count,
  onRetry,
}: {
  event: AgentToolStatusEvent;
  count: number;
  onRetry?: (event: AgentToolStatusEvent) => void;
}) {
  const { t } = useTranslation("canvas");
  const tool = getToolLabel(event.payload.toolName, event.payload.labelKey, t);
  const keyNeed = getApiKeyNeed(event.payload.errorCode);
  const resolvedError = keyNeed
    ? getApiKeyCopy(keyNeed, event.payload.errorDetails).message
    : resolveToolStatusErrorMessage(event.payload, t);
  if (isActiveGenerationLimitError(event.payload.errorCode)) {
    return (
      <EventCard
        icon={<WarningIcon className="h-3.5 w-3.5" />}
        title={formatGroupedTitle(t("chat.generationLimit.title"), count, t)}
      >
        <AgentGenerationLimitNotice details={event.payload.errorDetails} showTitle={false} />
      </EventCard>
    );
  }
  let icon = <CursorClickIcon className="h-3.5 w-3.5" />;
  if (event.payload.status === "pending" || event.payload.status === "retry") {
    icon = <BerryOrbit className="size-3.5" />;
  } else if (event.payload.status === "success") {
    icon = <CheckCircleIcon className="h-3.5 w-3.5 text-[#22C55E]" />;
  } else if (event.payload.status === "error") {
    icon = <WarningIcon className="h-3.5 w-3.5 text-destructive" />;
  }

  return (
    <EventCard
      icon={icon}
      title={formatGroupedTitle(
        t(`agentEvents.toolStatus.${event.payload.status}`, { tool }),
        count,
        t,
      )}
    >
      <div className="flex min-w-0 flex-wrap items-start gap-2">
        {resolvedError ? (
          <span className="min-w-0 flex-1 basis-40 whitespace-normal wrap-break-word text-destructive">
            {resolvedError}
          </span>
        ) : null}
        {keyNeed ? <AddApiKeyButton need={keyNeed} className="h-7" /> : null}
        {event.payload.status === "error" && onRetry ? (
          <button
            type="button"
            onClick={() => onRetry(event)}
            className="ml-auto shrink-0 rounded-full bg-background/80 px-2 py-1 text-[11px] font-medium text-foreground shadow-[inset_0_0_0_1px_hsl(var(--border)/0.72)] transition-colors hover:bg-background"
          >
            {t("agentEvents.error.retry")}
          </button>
        ) : null}
      </div>
    </EventCard>
  );
}

function formatGroupedTitle(
  title: string,
  count: number,
  t: (key: string, options: Record<string, unknown>) => string,
) {
  if (count <= 1) return title;
  return t("agentEvents.groupCount", { label: title, count });
}

function normalizeMediaUrl(url: string | null | undefined): string | undefined {
  return url ? url.split("?")[0] : undefined;
}

export function findCanvasShapeForMedia(
  editor: Editor,
  opts: { url?: string; taskId?: string; mediaId?: string; outputIndex?: number },
): TLShape | null {
  const shapes = editor.getCurrentPageShapes();
  const targetUrl = normalizeMediaUrl(opts.url);

  if (opts.taskId) {
    for (const shape of shapes) {
      const binding = readGenerationBinding(shape.meta);
      if (
        binding?.taskId === opts.taskId &&
        ((opts.mediaId && binding.mediaId === opts.mediaId) ||
          (binding.mediaId === undefined &&
            opts.outputIndex !== undefined &&
            binding.outputIndex === opts.outputIndex))
      ) {
        return shape;
      }
      const meta = shape.meta as Record<string, unknown> | undefined;
      if (meta?.taskId === opts.taskId && (!opts.mediaId || meta.imageId === opts.mediaId)) {
        return shape;
      }
    }
  }

  if (targetUrl) {
    for (const shape of shapes) {
      if (shape.type !== "image" && shape.type !== "video") continue;
      const meta = shape.meta as Record<string, unknown> | undefined;
      const assetId = (shape.props as { assetId?: string }).assetId;
      const asset = assetId ? editor.getAsset(assetId as Parameters<Editor["getAsset"]>[0]) : null;
      const assetSrc =
        asset?.props && "src" in asset.props && typeof asset.props.src === "string"
          ? asset.props.src
          : undefined;
      const candidates = [
        assetSrc,
        typeof meta?.videoUrl === "string" ? meta.videoUrl : undefined,
        typeof meta?.localPreviewUrl === "string" ? meta.localPreviewUrl : undefined,
      ];
      if (candidates.some((candidate) => normalizeMediaUrl(candidate) === targetUrl)) {
        return shape;
      }
    }
  }

  if (opts.taskId) {
    for (const shape of shapes) {
      const binding = readGenerationBinding(shape.meta);
      const meta = shape.meta as Record<string, unknown> | undefined;
      if (binding?.taskId === opts.taskId || meta?.taskId === opts.taskId) {
        return shape;
      }
    }
  }

  return null;
}

export function locateMediaOnCanvas(
  editor: Editor | null,
  opts: { url?: string; taskId?: string; mediaId?: string; outputIndex?: number },
): boolean {
  if (!editor) return false;
  const shape = findCanvasShapeForMedia(editor, opts);
  if (!shape) return false;
  editor.select(shape.id);
  editor.zoomToSelection({ animation: { duration: 220 } });
  return true;
}

function MediaResultCard({
  event,
  onAddMediaToCanvas,
}: {
  event: AgentMediaResultEvent;
  onAddMediaToCanvas?: (event: AgentMediaResultEvent) => void;
}) {
  const { t } = useTranslation("canvas");
  const editor = useAgentStore((state) => state.editorRef);
  const isVideo = event.payload.mediaType === "video";

  const handleLocate = () => {
    const found = locateMediaOnCanvas(editor, {
      url: event.payload.url,
      taskId: event.payload.taskId,
      mediaId: event.payload.mediaId,
    });
    if (!found) {
      toast.info(t("shortcutsMenus.locateNotFound"));
    }
  };

  return (
    <EventCard
      icon={
        isVideo ? (
          <VideoCameraIcon className="h-3.5 w-3.5" />
        ) : (
          <ImageIcon className="h-3.5 w-3.5" />
        )
      }
      title={t(isVideo ? "agentEvents.media.videoTitle" : "agentEvents.media.imageTitle")}
    >
      <div className="group relative overflow-hidden rounded-[10px] border border-border/60 bg-background/70">
        {isVideo ? (
          <video
            controls
            muted
            playsInline
            src={event.payload.url}
            className="aspect-video w-full bg-background object-cover"
            aria-label={t("agentEvents.media.videoLabel")}
          />
        ) : (
          <CdnImage
            src={event.payload.url}
            alt={event.payload.name ?? t("agentEvents.media.imageAlt")}
            className="aspect-video w-full bg-background object-cover"
          />
        )}
        {editor ? (
          <div className="absolute right-1.5 top-1.5 z-10 flex gap-1 opacity-100 sm:opacity-0 sm:transition-opacity sm:group-hover:opacity-100 sm:group-focus-within:opacity-100">
            <button
              type="button"
              onClick={handleLocate}
              aria-label={t("shortcutsMenus.locateOnCanvas")}
              title={t("shortcutsMenus.locateOnCanvas")}
              className="flex h-8 w-8 items-center justify-center rounded-lg border border-border/70 bg-background/85 text-foreground shadow-md backdrop-blur-sm transition-colors hover:bg-accent"
            >
              <CrosshairIcon className="h-4 w-4" />
            </button>
          </div>
        ) : null}
      </div>
      {event.payload.prompt ? <p className="mt-2 line-clamp-2">{event.payload.prompt}</p> : null}
      {onAddMediaToCanvas ? (
        <button
          type="button"
          onClick={() => onAddMediaToCanvas(event)}
          className="mt-2 rounded-full bg-background/80 px-2.5 py-1 text-[11px] font-medium text-foreground shadow-[inset_0_0_0_1px_hsl(var(--border)/0.72)] transition-colors hover:bg-background"
        >
          {t("agentEvents.media.addToCanvas")}
        </button>
      ) : null}
    </EventCard>
  );
}

function CanvasChangeCard({ event, count }: { event: AgentCanvasChangeEvent; count: number }) {
  const { t } = useTranslation("canvas");
  const action = t(`agentEvents.canvas.actions.${event.payload.action}`);
  const summary =
    event.payload.summary ??
    (count > 1
      ? t("agentEvents.canvas.grouped", {
          action,
          count: event.payload.shapeIds.length,
          runs: count,
        })
      : t("agentEvents.canvas.fallback", {
          action,
          count: event.payload.shapeIds.length,
        }));

  return (
    <EventCard
      icon={<CursorClickIcon className="h-3.5 w-3.5" />}
      title={t("agentEvents.canvas.title")}
    >
      {summary}
    </EventCard>
  );
}

function ErrorCard({
  event,
  onRetry,
}: {
  event: AgentErrorEvent;
  onRetry?: (event: AgentErrorEvent) => void;
}) {
  const { t } = useTranslation("canvas");

  return (
    <EventCard
      icon={<WarningIcon className="h-3.5 w-3.5 text-destructive" />}
      title={t("agentEvents.error.title")}
    >
      <div className="flex items-center gap-2">
        <span className="min-w-0 flex-1 text-destructive">{event.payload.message}</span>
        {event.payload.retryable && onRetry ? (
          <button
            type="button"
            onClick={() => onRetry(event)}
            className="ml-auto shrink-0 rounded-full bg-background/80 px-2 py-1 text-[11px] font-medium text-foreground shadow-[inset_0_0_0_1px_hsl(var(--border)/0.72)] transition-colors hover:bg-background"
          >
            {t("agentEvents.error.retry")}
          </button>
        ) : null}
      </div>
    </EventCard>
  );
}

export function AgentEventCards({ events, onAddMediaToCanvas, onRetry }: AgentEventCardsProps) {
  const { t } = useTranslation("canvas");
  const displayItems = getAgentEventDisplayItems(events);
  if (displayItems.length === 0) return null;

  return (
    <div className="space-y-2">
      {displayItems.map((item) => {
        const key = getDisplayItemKey(item);
        if (item.type === "tool_status") {
          return (
            <ToolStatusCard key={key} event={item.event} count={item.count} onRetry={onRetry} />
          );
        }
        if (item.type === "media_result") {
          return (
            <MediaResultCard key={key} event={item.event} onAddMediaToCanvas={onAddMediaToCanvas} />
          );
        }
        if (item.type === "canvas_change") {
          return <CanvasChangeCard key={key} event={item.event} count={item.count} />;
        }
        if (item.type === "error") {
          return <ErrorCard key={key} event={item.event} onRetry={onRetry} />;
        }
        if (item.type === "text_segment") {
          return (
            <EventCard
              key={key}
              icon={<SparkleIcon className="h-3.5 w-3.5" />}
              title={t(`agentEvents.role.${item.event.payload.role ?? "assistant"}`)}
            >
              <p className="whitespace-pre-wrap wrap-break-word">{item.event.payload.text}</p>
            </EventCard>
          );
        }
        return (
          <EventCard
            key={key}
            icon={<SparkleIcon className="h-3.5 w-3.5" />}
            title={t("agentEvents.suggestion")}
          >
            {item.event.payload.text}
          </EventCard>
        );
      })}
    </div>
  );
}

function getDisplayItemKey(item: AgentEventDisplayItem) {
  return `${item.type}:${item.event.id}:${item.count}`;
}
