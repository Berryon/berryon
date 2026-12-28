import { useEffect, useMemo, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import type { TLShapeId } from "tldraw";
import { readGenerationBinding } from "@/lib/generation-binding";
import { useAgentStore } from "@/stores/use-agent-store";
import { AgentLauncherPill } from "./canvas-agent-launcher-pill";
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
    <AgentLauncherPill
      state={state}
      side={agentPanelSide}
      label={t(`chat.${key}`, values)}
      onOpen={open}
    >
      {canReveal ? (
        <button
          type="button"
          onClick={revealResults}
          className="mr-1 hidden h-8 shrink-0 items-center rounded-full px-3 text-primary text-xs outline-hidden transition-colors hover:bg-accent focus-visible:ring-2 focus-visible:ring-ring lg:flex"
        >
          {t("chat.launcher.view")}
        </button>
      ) : null}
    </AgentLauncherPill>
  );
}
