import { useEffect, useMemo, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import type { TLShapeId } from "tldraw";
import { readGenerationBinding } from "@/lib/generation-binding";
import { cn } from "@/lib/utils";
import { useAgentStore } from "@/stores/use-agent-store";
import { AgentIcon } from "./agent-icon";
import { launcherCopy, summarizeLatestRound } from "./canvas-agent-launcher-state";

/**
 * The collapsed Agent. It sits bottom-left, where the panel docks, and reads like a closed
 * composer: an invitation when idle, a one-line status while the Agent or its images are still
 * working, and a quiet notice when a round finished out of view.
 */
export function CanvasAgentLauncher() {
  const { t } = useTranslation("canvas");
  const openPanel = useAgentStore((state) => state.openPanel);
  const agentPanelSide = useAgentStore((state) => state.agentPanelSide);
  const isWorking = useAgentStore((state) => state.isWorking);
  const history = useAgentStore((state) => state.chatHistory);
  const editor = useAgentStore((state) => state.editorRef);
  const projectId = useAgentStore((state) => state.activeProjectId);
  const round = useMemo(() => summarizeLatestRound(history), [history]);
  const busy = isWorking || round.pending > 0;
  const [unreadMessageId, setUnreadMessageId] = useState<string | null>(null);
  const wasBusy = useRef(busy);

  useEffect(() => {
    if (wasBusy.current && !busy) setUnreadMessageId(round.messageId);
    wasBusy.current = busy;
  }, [busy, round.messageId]);

  useEffect(() => {
    if (projectId !== undefined) setUnreadMessageId(null);
  }, [projectId]);

  const done = !busy && unreadMessageId !== null && unreadMessageId === round.messageId;
  const state = (busy && "working") || (done && "done") || "idle";
  const copy = launcherCopy(round, state);
  const { key, ...values } =
    copy.key === "launcher.generating" ? { ...copy, name: copy.name ? ` ${copy.name}` : "" } : copy;
  const canReveal = done && round.resultTaskIds.length > 0;

  function open() {
    setUnreadMessageId(null);
    openPanel();
  }

  function revealResults() {
    setUnreadMessageId(null);
    const taskIds = new Set(round.resultTaskIds);
    const ids = (editor?.getCurrentPageShapes() ?? [])
      .filter((shape) => {
        const binding = readGenerationBinding(shape.meta);
        return binding !== null && taskIds.has(binding.taskId);
      })
      .map((shape) => shape.id as TLShapeId);
    if (!editor || ids.length === 0) return openPanel();
    editor.select(...ids);
    editor.zoomToSelection({ animation: { duration: 240 } });
  }

  return (
    <div
      data-agent-launcher={state}
      data-agent-launcher-side={agentPanelSide}
      className={cn(
        "pointer-events-auto fixed bottom-36 z-200 flex h-10 items-center rounded-full border border-border/70 bg-popover/85 text-foreground shadow-[inset_0_1px_0_hsl(var(--foreground)/0.04),0_14px_34px_-14px_rgba(0,0,0,0.7)] backdrop-blur-md transition-[left,right,bottom,border-color] duration-200 ease-out hover:border-border",
        agentPanelSide === "right" ? "md:bottom-15" : "md:bottom-3",
      )}
      style={
        agentPanelSide === "right"
          ? { right: "calc(var(--right-drawer-inset, 0px) + 12px)" }
          : { left: "calc(var(--left-resource-inset, 0px) + 12px)" }
      }
    >
      <button
        type="button"
        onClick={open}
        aria-label={t("chat.openAssistant")}
        title={t("chat.openAssistant")}
        className="flex h-full min-w-0 items-center gap-2.5 rounded-full pr-1 pl-1 outline-hidden focus-visible:ring-2 focus-visible:ring-ring lg:pr-4"
      >
        <span className="agent-launcher-orb" data-busy={busy}>
          <AgentIcon working={busy} className="relative z-10 size-[18px] text-foreground/85" />
          {done ? <span className="agent-launcher-unread" aria-hidden="true" /> : null}
        </span>
        <span aria-live="polite" className="hidden min-w-0 max-w-[17rem] text-[13px] lg:block">
          <span
            className={cn(
              "block max-w-full truncate",
              state === "idle" && "text-muted-foreground",
              state === "working" && "text-shimmer",
              state === "done" && "text-foreground/85",
            )}
          >
            {t(`chat.${key}`, values)}
          </span>
        </span>
      </button>
      {canReveal ? (
        <button
          type="button"
          onClick={revealResults}
          className="mr-1 hidden h-8 shrink-0 items-center rounded-full px-3 text-primary text-xs outline-hidden transition-colors hover:bg-accent focus-visible:ring-2 focus-visible:ring-ring lg:flex"
        >
          {t("chat.launcher.view")}
        </button>
      ) : null}
    </div>
  );
}
