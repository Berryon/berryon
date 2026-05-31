import { CdnImage } from "@/components/common/cdn-image";
import {
  CheckCircleIcon,
  CircleNotchIcon,
  CursorClickIcon,
  ImageIcon,
  QuestionIcon,
  SparkleIcon,
  VideoCameraIcon,
  WarningIcon,
} from "@phosphor-icons/react";
import type {
  AgentCanvasChangeEvent,
  AgentConfirmationRequestEvent,
  AgentErrorEvent,
  AgentEvent,
  AgentMediaResultEvent,
  AgentToolStatusEvent,
} from "@repo/shared";
import { useTranslation } from "react-i18next";
import { type AgentEventDisplayItem, getAgentEventDisplayItems } from "./agent-event-display";

interface AgentEventCardsProps {
  events: AgentEvent[];
  onAddMediaToCanvas?: (event: AgentMediaResultEvent) => void;
  onCancelConfirmation?: (event: AgentConfirmationRequestEvent) => void | Promise<void>;
  onConfirmConfirmation?: (event: AgentConfirmationRequestEvent) => void | Promise<void>;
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
    <div className="rounded-[12px] border border-border/70 bg-muted/[0.42] p-3 text-sm text-foreground">
      <div className="flex items-center gap-2">
        <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-background/70 text-muted-foreground shadow-[inset_0_0_0_1px_hsl(var(--border)/0.64)]">
          {icon}
        </span>
        <span className="min-w-0 truncate font-medium">{title}</span>
      </div>
      {children ? (
        <div className="mt-2 text-xs leading-relaxed text-muted-foreground">{children}</div>
      ) : null}
    </div>
  );
}

const TOOL_NAME_LABEL_KEYS: Record<string, string> = {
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

function getToolLabel(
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
  const icon =
    event.payload.status === "pending" || event.payload.status === "retry" ? (
      <CircleNotchIcon className="h-3.5 w-3.5 animate-spin" />
    ) : event.payload.status === "success" ? (
      <CheckCircleIcon className="h-3.5 w-3.5 text-[#22C55E]" />
    ) : (
      <WarningIcon className="h-3.5 w-3.5 text-destructive" />
    );

  return (
    <EventCard
      icon={icon}
      title={formatGroupedTitle(
        t(`agentEvents.toolStatus.${event.payload.status}`, { tool }),
        count,
        t,
      )}
    >
      <div className="flex items-center gap-2">
        {event.payload.error ? (
          <span className="min-w-0 flex-1 text-destructive">{event.payload.error}</span>
        ) : null}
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

function MediaResultCard({
  event,
  onAddMediaToCanvas,
}: {
  event: AgentMediaResultEvent;
  onAddMediaToCanvas?: (event: AgentMediaResultEvent) => void;
}) {
  const { t } = useTranslation("canvas");
  const isVideo = event.payload.mediaType === "video";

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
      <div className="overflow-hidden rounded-[10px] border border-border/60 bg-background/70">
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

function ConfirmationCard({
  event,
  onCancelConfirmation,
  onConfirmConfirmation,
}: {
  event: AgentConfirmationRequestEvent;
  onCancelConfirmation?: (event: AgentConfirmationRequestEvent) => void | Promise<void>;
  onConfirmConfirmation?: (event: AgentConfirmationRequestEvent) => void | Promise<void>;
}) {
  const { t } = useTranslation("canvas");
  const creditsRange = event.payload.estimatedCreditsRange;

  return (
    <EventCard
      icon={<QuestionIcon className="h-3.5 w-3.5" />}
      title={event.payload.title ?? t("agentEvents.confirmation.title")}
    >
      <p>{event.payload.message}</p>
      {typeof event.payload.estimatedCredits === "number" ? (
        <p className="mt-1">
          {t("agentEvents.confirmation.credits", { credits: event.payload.estimatedCredits })}
        </p>
      ) : null}
      {creditsRange ? (
        <p className="mt-1">
          {t("agentEvents.confirmation.creditRange", {
            min: creditsRange.min,
            max: creditsRange.max,
          })}
        </p>
      ) : null}
      {onCancelConfirmation || onConfirmConfirmation ? (
        <div className="mt-2 flex gap-2">
          {onCancelConfirmation ? (
            <button
              type="button"
              onClick={() => onCancelConfirmation(event)}
              className="rounded-full bg-background/80 px-2.5 py-1 text-[11px] font-medium text-foreground shadow-[inset_0_0_0_1px_hsl(var(--border)/0.72)] transition-colors hover:bg-background"
            >
              {event.payload.cancelLabel ?? t("agentEvents.confirmation.cancel")}
            </button>
          ) : null}
          {onConfirmConfirmation ? (
            <button
              type="button"
              onClick={() => onConfirmConfirmation(event)}
              className="rounded-full bg-primary px-2.5 py-1 text-[11px] font-medium text-primary-foreground transition-colors hover:bg-primary/90"
            >
              {event.payload.confirmLabel ?? t("agentEvents.confirmation.confirm")}
            </button>
          ) : null}
        </div>
      ) : null}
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

export function AgentEventCards({
  events,
  onAddMediaToCanvas,
  onCancelConfirmation,
  onConfirmConfirmation,
  onRetry,
}: AgentEventCardsProps) {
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
        if (item.type === "confirmation_request") {
          return (
            <ConfirmationCard
              key={key}
              event={item.event}
              onCancelConfirmation={onCancelConfirmation}
              onConfirmConfirmation={onConfirmConfirmation}
            />
          );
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
              <p className="whitespace-pre-wrap break-words">{item.event.payload.text}</p>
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
