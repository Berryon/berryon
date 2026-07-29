import { BetaBadge } from "@/components/common/beta-badge";
import { useAgentEvents } from "@/hooks/use-agent-events";
import { useAgentMessages, useClearAgentMessages } from "@/hooks/use-agent-messages";
import type { BrandBindingStatus } from "@/lib/brand-brief";
import { getBrandSetupRoute } from "@/lib/routes";
import { cn } from "@/lib/utils";
import {
  AGENT_PANEL_MAX_WIDTH,
  AGENT_PANEL_MIN_WIDTH,
  useAgentStore,
} from "@/stores/use-agent-store";
import { useAIStore } from "@/stores/use-ai-store";
import {
  SparkleIcon,
  SpinnerGapIcon,
  TrashIcon,
  WarningCircleIcon,
  XIcon,
} from "@phosphor-icons/react";
import type { BrandContext } from "@repo/shared";
import { useCallback, useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { Link } from "react-router-dom";
import { AgentIcon } from "./agent-icon";
import { ChatPanelComposer } from "./chat-panel-composer";
import { ChatPanelContent } from "./chat-panel-content";

interface ChatPanelProps {
  brandContext: BrandContext | null;
  brandBindingStatus: BrandBindingStatus;
}

function preventHorizontalSwipe(event: React.WheelEvent) {
  if (event.deltaX > 0) {
    event.preventDefault();
  }
}

function ChatTriggerButton() {
  const { openPanel } = useAgentStore();
  const { t } = useTranslation("canvas");

  return (
    <button
      type="button"
      onClick={openPanel}
      className="pointer-events-auto fixed bottom-6 right-6 z-[200] flex h-12 w-12 items-center justify-center rounded-full bg-popover text-foreground transition-all hover:bg-accent active:scale-95"
      aria-label={t("chat.openAssistant")}
    >
      <AgentIcon className="h-6 w-6" />
    </button>
  );
}

function BrandContextStrip({ brandContext, brandBindingStatus }: ChatPanelProps) {
  const { t } = useTranslation("canvas");
  const projectId = useAIStore((state) => state.projectId);

  if (brandBindingStatus === "checking") {
    return (
      <div
        aria-live="polite"
        data-brand-status="checking"
        className="mx-3 mb-2 flex items-center gap-2 rounded-[12px] border border-border/70 bg-background/55 px-3 py-2 text-xs text-muted-foreground"
      >
        <SpinnerGapIcon className="h-3.5 w-3.5 shrink-0 animate-spin" />
        <span>{t("brandSetup.chat.contextChecking")}</span>
      </div>
    );
  }

  if (brandBindingStatus === "bound" && brandContext) {
    return (
      <div
        aria-live="polite"
        data-brand-status="bound"
        className="mx-3 mb-2 flex items-center gap-2 rounded-[12px] border border-border/70 bg-background/55 px-3 py-2 text-xs text-muted-foreground"
      >
        <SparkleIcon className="h-3.5 w-3.5 shrink-0 text-foreground" />
        <span className="min-w-0 truncate">
          {t("brandSetup.chat.contextStrip", { brandName: brandContext.brandName })}
        </span>
      </div>
    );
  }

  const messageKey =
    brandBindingStatus === "error"
      ? "brandSetup.chat.contextError"
      : "brandSetup.chat.contextUnbound";

  return (
    <div
      aria-live="polite"
      data-brand-status={brandBindingStatus}
      className="mx-3 mb-2 flex items-center gap-2 rounded-[12px] border border-border/70 bg-background/55 px-3 py-2 text-xs text-muted-foreground"
    >
      <WarningCircleIcon className="h-3.5 w-3.5 shrink-0" />
      <span className="min-w-0 flex-1">{t(messageKey)}</span>
      {projectId ? (
        <Link
          to={getBrandSetupRoute(projectId)}
          className="shrink-0 font-medium text-foreground underline-offset-2 hover:underline"
        >
          {t("brandSetup.chat.contextSetup")}
        </Link>
      ) : null}
    </div>
  );
}

function ChatPanelExpanded({ brandContext, brandBindingStatus }: ChatPanelProps) {
  const {
    closePanel,
    clearHistory,
    hydrateMessages,
    chatHistory,
    agentPanelWidth,
    setAgentPanelWidth,
  } = useAgentStore();
  const hasAgentEvents = useAgentStore((s) =>
    Object.values(s.agentEventsByRunId).some((events) => events.length > 0),
  );
  const projectId = useAIStore((s) => s.projectId);
  const { t } = useTranslation("canvas");
  const { data: dbMessages } = useAgentMessages(projectId ?? undefined);
  useAgentEvents(projectId ?? undefined);
  const clearMutation = useClearAgentMessages(projectId ?? undefined);
  // Track which projectId we last hydrated for
  const hydratedProjectRef = useRef<string | null>(null);
  const resizeDragRef = useRef<{ startX: number; startWidth: number } | null>(null);
  const [isResizing, setIsResizing] = useState(false);

  // When projectId changes, clear store so new project's messages can hydrate
  useEffect(() => {
    if (projectId && projectId !== hydratedProjectRef.current) {
      clearHistory();
      hydratedProjectRef.current = null;
    }
  }, [projectId, clearHistory]);

  // Hydrate store from DB when we have messages for current project
  useEffect(() => {
    if (!projectId || hydratedProjectRef.current === projectId) return;
    if (dbMessages && dbMessages.length > 0) {
      hydratedProjectRef.current = projectId;
      hydrateMessages(dbMessages);
    } else if (dbMessages && dbMessages.length === 0) {
      // DB returned empty — mark as hydrated to avoid re-checking
      hydratedProjectRef.current = projectId;
    }
  }, [projectId, dbMessages, hydrateMessages]);

  const handleClear = useCallback(() => {
    clearHistory();
    clearMutation.mutate();
  }, [clearHistory, clearMutation]);
  const canClearHistory = chatHistory.length > 0 || hasAgentEvents;
  const handleResizePointerDown = useCallback(
    (event: React.PointerEvent<HTMLDivElement>) => {
      if (event.button !== 0) return;
      event.preventDefault();
      resizeDragRef.current = { startX: event.clientX, startWidth: agentPanelWidth };
      setIsResizing(true);
    },
    [agentPanelWidth],
  );

  const handleResizeKeyDown = useCallback(
    (event: React.KeyboardEvent<HTMLDivElement>) => {
      if (event.key === "ArrowLeft") {
        event.preventDefault();
        setAgentPanelWidth(agentPanelWidth + 24);
      } else if (event.key === "ArrowRight") {
        event.preventDefault();
        setAgentPanelWidth(agentPanelWidth - 24);
      } else if (event.key === "Home") {
        event.preventDefault();
        setAgentPanelWidth(AGENT_PANEL_MIN_WIDTH);
      } else if (event.key === "End") {
        event.preventDefault();
        setAgentPanelWidth(AGENT_PANEL_MAX_WIDTH);
      }
    },
    [agentPanelWidth, setAgentPanelWidth],
  );

  useEffect(() => {
    if (!isResizing) return;

    const previousCursor = document.body.style.cursor;
    const previousUserSelect = document.body.style.userSelect;
    document.body.style.cursor = "col-resize";
    document.body.style.userSelect = "none";

    const handlePointerMove = (event: PointerEvent) => {
      const drag = resizeDragRef.current;
      if (!drag) return;
      setAgentPanelWidth(drag.startWidth + drag.startX - event.clientX);
    };

    const stopResize = () => {
      resizeDragRef.current = null;
      setIsResizing(false);
    };

    window.addEventListener("pointermove", handlePointerMove);
    window.addEventListener("pointerup", stopResize);
    window.addEventListener("pointercancel", stopResize);

    return () => {
      document.body.style.cursor = previousCursor;
      document.body.style.userSelect = previousUserSelect;
      window.removeEventListener("pointermove", handlePointerMove);
      window.removeEventListener("pointerup", stopResize);
      window.removeEventListener("pointercancel", stopResize);
    };
  }, [isResizing, setAgentPanelWidth]);

  return (
    <div
      onWheelCapture={preventHorizontalSwipe}
      className="pointer-events-auto fixed inset-y-0 right-0 z-[200] flex w-full max-w-full select-text flex-col border-border/80 border-l bg-popover/[0.82] shadow-[-18px_0_48px_hsl(var(--background)/0.28)] backdrop-blur-md overscroll-contain md:min-w-[320px]"
      style={{ width: agentPanelWidth }}
    >
      <div
        role="separator"
        aria-label={t("chat.resizePanel")}
        aria-orientation="vertical"
        aria-valuemin={AGENT_PANEL_MIN_WIDTH}
        aria-valuemax={AGENT_PANEL_MAX_WIDTH}
        aria-valuenow={agentPanelWidth}
        tabIndex={0}
        onPointerDown={handleResizePointerDown}
        onKeyDown={handleResizeKeyDown}
        className={cn(
          "absolute inset-y-0 -left-1.5 z-20 flex w-3 cursor-col-resize justify-center outline-none transition-colors before:my-3 before:w-px before:rounded-full before:bg-transparent before:transition-colors hover:bg-foreground/[0.02] hover:before:bg-border focus-visible:before:bg-ring",
          isResizing && "bg-foreground/[0.03] before:bg-ring",
        )}
      />
      {/* Header */}
      <div className="flex items-center justify-between px-4 py-3">
        <div className="flex items-center gap-2">
          <AgentIcon className="h-5 w-5 text-foreground" />
          <span className="text-sm font-semibold text-foreground">{t("chat.assistantName")}</span>
          <BetaBadge label={t("chat.betaLabel")} />
        </div>
        <div className="flex items-center gap-1">
          {canClearHistory && (
            <button
              type="button"
              onClick={handleClear}
              className="rounded-[10px] p-1.5 text-muted-foreground transition-colors hover:bg-accent hover:text-foreground"
              aria-label={t("chat.clearHistory")}
            >
              <TrashIcon className="h-4 w-4" />
            </button>
          )}
          <button
            type="button"
            onClick={closePanel}
            className="rounded-[10px] p-1.5 text-muted-foreground transition-colors hover:bg-accent hover:text-foreground"
            aria-label={t("chat.closePanel")}
          >
            <XIcon className="h-4 w-4" />
          </button>
        </div>
      </div>

      <ChatPanelContent />

      <div className="relative border-t border-border/80 bg-[linear-gradient(180deg,hsl(var(--popover)/0.96),hsl(var(--popover)/0.9))]">
        <div className="pointer-events-none absolute inset-x-0 top-0 h-8 bg-[linear-gradient(180deg,hsl(var(--background)/0.12),transparent)]" />
        <div className="relative">
          <BrandContextStrip brandContext={brandContext} brandBindingStatus={brandBindingStatus} />
          <ChatPanelComposer />
        </div>
      </div>
    </div>
  );
}

export function ChatPanel({ brandContext, brandBindingStatus }: ChatPanelProps) {
  const isOpen = useAgentStore((s) => s.isOpen);

  return isOpen ? (
    <ChatPanelExpanded brandContext={brandContext} brandBindingStatus={brandBindingStatus} />
  ) : (
    <ChatTriggerButton />
  );
}
