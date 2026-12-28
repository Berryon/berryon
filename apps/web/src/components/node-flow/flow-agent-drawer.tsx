import { ArrowCounterClockwiseIcon, SparkleIcon, XIcon } from "@phosphor-icons/react";
import type { AgentMessageSegment, NodeFlowDocument } from "@repo/shared";
import { useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { AgentBalanceBlock, isBalanceBlockedRun } from "@/components/canvas/agent-balance-block";
import { openSettingsModal } from "@/components/settings/settings-context";
import { Button } from "@/components/ui/button";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { env } from "@/env";
import { useCostLabel } from "@/lib/billing-display";
import { isComposingKey } from "@/lib/ime-keyboard";
import type { FlowAgentRunController } from "@/pages/node-flow/use-flow-agent-run";
import type { NodeFlowEditor } from "@/pages/node-flow/use-node-flow-editor";
import { FlowAgentMediaCard } from "./flow-agent-media-card";
import { FlowAgentRunCard } from "./flow-agent-run-card";
import { flowAgentUndoGroup, useFlowAgentChat } from "./use-flow-agent-chat";
import { nodeFlowWheelGuard } from "./wheel-guard";
import "./flow-agent-drawer.css";

const MAX_MESSAGE_LENGTH = 10_000;
const AUTO_BUDGETS = [1_000_000, 5_000_000, 20_000_000];

export interface NodeFlowAgentDrawerProps {
  projectId: string;
  ownerId: string;
  nodeCount: number;
  editor: Pick<
    NodeFlowEditor,
    "commit" | "getNewNodeDraft" | "graph" | "selectedIds" | "undo" | "undoGroup" | "canUndo"
  >;
  readDocument: () => NodeFlowDocument;
  run: FlowAgentRunController;
  open: boolean;
  locked?: boolean;
  onClose: () => void;
}

export function NodeFlowAgentDrawer({
  projectId,
  ownerId,
  nodeCount,
  editor,
  readDocument,
  run,
  open,
  locked = false,
  onClose,
}: NodeFlowAgentDrawerProps) {
  const { t } = useTranslation("nodeFlow");
  const costLabel = useCostLabel("compact");
  const [input, setInput] = useState("");
  const chat = useFlowAgentChat({ projectId, ownerId, editor, readDocument, run, open });
  const bodyRef = useRef<HTMLDivElement>(null);
  const lastMessage = chat.messages.at(-1);

  // biome-ignore lint/correctness/useExhaustiveDependencies: new content is the scroll trigger
  useEffect(() => {
    bodyRef.current?.scrollTo({ top: bodyRef.current.scrollHeight });
  }, [open, lastMessage?.id, lastMessage?.segments, chat.error, run.request, run.media?.batch]);

  if (!open) return null;

  const submit = async (raw: string) => {
    const message = raw.trim();
    if (!message || chat.working || locked) return;
    setInput("");
    const sent = await chat.send(message);
    if (!sent) setInput((current) => (current.trim() ? current : message));
  };

  const starters = [
    t("flowAgent.starters.productVideo"),
    t("flowAgent.starters.characterSheet"),
    t("flowAgent.starters.voiceoverBranch"),
  ];

  const renderSegment = (segment: AgentMessageSegment, key: string) => {
    if (segment.type === "text")
      return segment.content ? (
        <div key={key} className="nf-flow-agent-text">
          {segment.content}
        </div>
      ) : null;
    if (segment.type === "error")
      return (
        <div key={key} role="alert" className="nf-flow-agent-alert" data-kind="error">
          {segment.message}
        </div>
      );
    if (segment.type === "flow_run") {
      const count = (result: string) =>
        segment.nodes.filter((node) => node.result === result).length;
      const failed = count("failed") + count("not_started");
      return (
        <div key={key} className="nf-flow-agent-step" data-state={failed ? "failed" : "done"}>
          {t("flowAgent.run.succeeded", { count: count("succeeded") })}
          {failed > 0 && ` · ${t("flowAgent.run.unfinished", { count: failed })}`}
        </div>
      );
    }
    if (segment.type !== "action") return null;
    const { type, status } = segment.action;
    if (
      type !== "edit_flow" &&
      type !== "read_flow" &&
      type !== "list_models" &&
      type !== "edit_media" &&
      type !== "run_nodes"
    )
      return null;
    let state: "running" | "done" | "failed" = "running";
    if (status === "success") state = "done";
    else if (status === "error") state = "failed";
    return (
      <div key={key} className="nf-flow-agent-step" data-state={state}>
        {t(`flowAgent.steps.${type}.${state}`)}
      </div>
    );
  };

  return (
    <aside
      ref={nodeFlowWheelGuard}
      className="nf-flow-agent nodrag nopan nowheel"
      data-flow-agent-drawer="true"
      data-canvas-shortcuts="off"
      aria-label={t("flowAgent.title")}
      onPointerDown={(event) => event.stopPropagation()}
    >
      <header className="nf-flow-agent-header">
        <div className="nf-flow-agent-heading">
          <div className="nf-flow-agent-title">
            <SparkleIcon size={16} weight="fill" aria-hidden />
            <span>{t("flowAgent.title")}</span>
          </div>
          <span className="nf-flow-agent-subtitle">
            {editor.selectedIds.length > 0
              ? t("flowAgent.selectedContext", { count: editor.selectedIds.length })
              : t("flowAgent.graphContext", { count: nodeCount })}
          </span>
        </div>
        <button
          type="button"
          className="nf-flow-agent-icon-btn"
          aria-label={t("flowAgent.close")}
          onClick={onClose}
        >
          <XIcon size={16} aria-hidden />
        </button>
      </header>

      <div ref={bodyRef} className="nf-flow-agent-body" aria-live="polite">
        {chat.messages.length === 0 && !chat.loadingHistory && (
          <div className="nf-flow-agent-empty">
            <p className="m-0">{t("flowAgent.emptyHint")}</p>
            <div className="nf-flow-agent-starters">
              {starters.map((goal) => (
                <button
                  key={goal}
                  type="button"
                  className="nf-flow-agent-starter"
                  disabled={locked || chat.working}
                  onClick={() => void submit(goal)}
                >
                  {goal}
                </button>
              ))}
            </div>
          </div>
        )}
        {chat.messages.map((message) => {
          const status = message.run?.status;
          const runId = message.run?.runId;
          const undoable =
            !chat.working && !!runId && editor.undoGroup === flowAgentUndoGroup(runId);
          const empty = message.segments.every(
            (segment) => segment.type === "text" && !segment.content,
          );
          return (
            <div key={message.id} className="nf-flow-agent-msg" data-role={message.role}>
              {message.segments.map((segment, index) =>
                renderSegment(segment, `${message.id}-${index}`),
              )}
              {status === "running" && empty && (
                <div className="nf-flow-agent-step" data-state="running">
                  {t("flowAgent.working")}
                </div>
              )}
              {(status === "cancelled" ||
                status === "interrupted" ||
                status === "limit_reached") && (
                <div className="nf-flow-agent-note">{t(`flowAgent.runStatus.${status}`)}</div>
              )}
              {isBalanceBlockedRun(message.run) && <AgentBalanceBlock />}
              {undoable && (
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  className="h-7 self-start px-2.5 text-xs"
                  disabled={locked}
                  onClick={editor.undo}
                >
                  <ArrowCounterClockwiseIcon size={13} aria-hidden />
                  {t("flowAgent.undo")}
                </Button>
              )}
            </div>
          );
        })}
        <FlowAgentRunCard
          run={run}
          disabled={locked || run.media?.busy}
          working={chat.working}
          onContinue={chat.continueRun}
        />
        {run.media && <FlowAgentMediaCard media={run.media} disabled={locked || run.running} />}
        {chat.error && (
          <div role="alert" className="nf-flow-agent-alert" data-kind={chat.error.kind}>
            <span>
              {chat.error.kind === "not-configured"
                ? t(env.VITE_SELF_HOST_MODE ? "flowAgent.missingKeyCallout" : "flowAgent.failed")
                : chat.error.message || t("flowAgent.failed")}
            </span>
            {env.VITE_SELF_HOST_MODE && chat.error.kind === "not-configured" && (
              <Button
                type="button"
                size="sm"
                variant="outline"
                className="h-7 self-start px-2.5 text-xs"
                onClick={() => openSettingsModal("byok")}
              >
                {t("flowAgent.openSettings")}
              </Button>
            )}
          </div>
        )}
      </div>

      <footer className="nf-flow-agent-footer">
        <form
          className="nf-flow-agent-form"
          onSubmit={(event) => {
            event.preventDefault();
            void submit(input);
          }}
        >
          <textarea
            className="nf-flow-agent-input nodrag nopan nowheel"
            value={input}
            maxLength={MAX_MESSAGE_LENGTH}
            disabled={locked}
            placeholder={t("flowAgent.placeholder")}
            aria-label={t("flowAgent.placeholder")}
            onChange={(event) => setInput(event.target.value)}
            onKeyDown={(event) => {
              if (event.key !== "Enter" || event.shiftKey || isComposingKey(event.nativeEvent))
                return;
              event.preventDefault();
              if (!event.repeat) void submit(input);
            }}
          />
          {chat.working ? (
            <Button type="button" size="sm" variant="outline" onClick={chat.stop}>
              {t("flowAgent.stop")}
            </Button>
          ) : (
            <Button type="submit" size="sm" disabled={locked || !input.trim()}>
              {t("flowAgent.send")}
            </Button>
          )}
        </form>
        {run.billingEnabled ? (
          <div className="nf-flow-agent-budget">
            <Select
              disabled={run.held}
              value={run.autoBudgetMicroUsd === null ? "ask" : "auto"}
              onValueChange={(value) =>
                run.setAutoBudgetMicroUsd(value === "ask" ? null : Number(value))
              }
            >
              <SelectTrigger className="h-8 text-xs" aria-label={t("flowAgent.budget.label")}>
                <SelectValue>
                  {run.autoBudgetMicroUsd === null
                    ? t("flowAgent.budget.ask")
                    : t("flowAgent.budget.left", { cost: costLabel(run.autoBudgetMicroUsd) })}
                </SelectValue>
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="ask">{t("flowAgent.budget.ask")}</SelectItem>
                {AUTO_BUDGETS.map((amount) => (
                  <SelectItem key={amount} value={String(amount)}>
                    {t("flowAgent.budget.auto", { cost: costLabel(amount) })}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        ) : (
          <p className="nf-flow-agent-hint">{t("flowAgent.hint")}</p>
        )}
      </footer>
    </aside>
  );
}
