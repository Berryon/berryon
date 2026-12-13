import { ArrowCounterClockwiseIcon, SparkleIcon, TrashIcon, XIcon } from "@phosphor-icons/react";
import type {
  FlowAgentHistoryItem,
  FlowAgentOperation,
  FlowAgentPlanRequest,
  FlowAgentPlanResponse,
  NodeFlowDocument,
} from "@repo/shared";
import { useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import { openSettingsModal } from "@/components/settings/settings-context";
import { Button } from "@/components/ui/button";
import { env } from "@/env";
import { isComposingKey } from "@/lib/ime-keyboard";
import {
  type ApplyFlowAgentOperationsResult,
  type FlowAgentApplicableOperation,
  serializeFlowAgentGraph,
} from "@/lib/node-flow-agent-plan";
import { classifyFlowAiError, type FlowAiErrorState, requestFlowAgentPlan } from "./flow-ai-client";
import { nodeFlowWheelGuard } from "./wheel-guard";
import "./flow-agent-drawer.css";

export interface NodeFlowAgentDrawerProps {
  projectId: string;
  document: NodeFlowDocument;
  selectedNodeIds: readonly string[];
  open: boolean;
  locked?: boolean;
  onOpenChange: (open: boolean) => void;
  onApplyOperations: (
    operations: readonly FlowAgentApplicableOperation[],
  ) => ApplyFlowAgentOperationsResult | null;
  onUndo?: () => void;
  canUndo?: boolean;
  /** Optional injection for unit tests without network calls. */
  planGraph?: (input: FlowAgentPlanRequest) => Promise<FlowAgentPlanResponse>;
  /** Overrides VITE_SELF_HOST_MODE for unit tests. */
  selfHostMode?: boolean;
}

interface DrawerMessage {
  id: string;
  role: "user" | "assistant";
  content: string;
  operations?: FlowAgentOperation[];
  applied?: boolean;
  appliedCount?: number;
  warnings?: string[];
}

const MAX_PROMPT_LENGTH = 4_000;

function buildOperationLabelResolver(
  document: NodeFlowDocument,
  operations: readonly FlowAgentOperation[],
) {
  const refTitles = new Map<string, string>();
  for (const op of operations) {
    if (op.type === "add_node") {
      refTitles.set(op.refId, op.title?.trim() || op.refId);
    }
  }
  const existingTitles = new Map(
    document.nodes.map((node) => [node.id, node.title.trim() || node.id]),
  );
  return (idOrRef: string) => refTitles.get(idOrRef) ?? existingTitles.get(idOrRef) ?? idOrRef;
}

function buildAnsweredHistory(messages: readonly DrawerMessage[]): FlowAgentHistoryItem[] {
  const paired: DrawerMessage[] = [];
  for (let i = 0; i < messages.length; i += 1) {
    const current = messages[i];
    if (current.role === "user") {
      const next = messages[i + 1];
      if (next?.role !== "assistant") continue;
    }
    paired.push(current);
  }
  return paired
    .slice(-16)
    .map((entry) => ({ role: entry.role, content: entry.content.slice(0, MAX_PROMPT_LENGTH) }));
}

function getDrawerAlertMessage(
  error: FlowAiErrorState,
  t: (key: string) => string,
  selfHostMode: boolean,
): string {
  if (selfHostMode && error.missingKey) return t("flowAgent.missingKeyCallout");
  if (selfHostMode && error.authFailed) return t("flowAgent.authFailedCallout");
  return error.message;
}

export function NodeFlowAgentDrawer({
  projectId,
  document,
  selectedNodeIds,
  open,
  locked = false,
  onOpenChange,
  onApplyOperations,
  onUndo,
  canUndo = false,
  planGraph = requestFlowAgentPlan,
  selfHostMode = env.VITE_SELF_HOST_MODE,
}: NodeFlowAgentDrawerProps) {
  const { t } = useTranslation("nodeFlow");
  const [input, setInput] = useState("");
  const [autoApply, setAutoApply] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<FlowAiErrorState | null>(null);
  const [messages, setMessages] = useState<DrawerMessage[]>([]);
  const [lastAppliedMessageId, setLastAppliedMessageId] = useState<string | null>(null);

  const starterGoals = useMemo(
    () => [
      t("flowAgent.starters.productVideo"),
      t("flowAgent.starters.characterSheet"),
      t("flowAgent.starters.voiceoverBranch"),
    ],
    [t],
  );

  if (!open) return null;

  const applyPlanForMessage = (messageId: string, ops: readonly FlowAgentOperation[]) => {
    if (locked || ops.length === 0) return;
    const result = onApplyOperations(ops);
    if (!result) return;
    setLastAppliedMessageId(messageId);
    setMessages((prev) =>
      prev.map((msg) =>
        msg.id === messageId
          ? {
              ...msg,
              applied: true,
              appliedCount: result.appliedCount,
              warnings: result.warnings,
            }
          : msg,
      ),
    );
  };

  const handleUndoMessage = (messageId: string) => {
    if (locked || !onUndo || messageId !== lastAppliedMessageId) return;
    onUndo();
    setLastAppliedMessageId(null);
    setMessages((prev) =>
      prev.map((msg) =>
        msg.id === messageId
          ? {
              ...msg,
              applied: false,
              appliedCount: undefined,
              warnings: undefined,
            }
          : msg,
      ),
    );
  };

  const submitGoal = async (rawGoal: string) => {
    const message = rawGoal.trim();
    if (!message || loading || locked) return;

    const history = buildAnsweredHistory(messages);
    const userMsg: DrawerMessage = {
      id: `user-${crypto.randomUUID()}`,
      role: "user",
      content: message,
    };
    setMessages((prev) => [...prev, userMsg]);
    setInput("");
    setError(null);
    setLoading(true);

    try {
      const snapshot = serializeFlowAgentGraph(document);
      const response = await planGraph({
        projectId,
        message,
        selectedNodeIds: selectedNodeIds.slice(0, 50),
        nodes: snapshot.nodes,
        edges: snapshot.edges,
        history,
      });

      const assistantId = `assistant-${crypto.randomUUID()}`;
      let applied = false;
      let appliedCount: number | undefined;
      let warnings: string[] | undefined;

      if (autoApply && response.operations.length > 0) {
        const result = onApplyOperations(response.operations);
        if (result) {
          applied = true;
          appliedCount = result.appliedCount;
          warnings = result.warnings;
          setLastAppliedMessageId(assistantId);
        }
      }

      setMessages((prev) => [
        ...prev,
        {
          id: assistantId,
          role: "assistant",
          content: response.reply,
          operations: response.operations,
          applied,
          appliedCount,
          warnings,
        },
      ]);
    } catch (err) {
      setMessages((prev) => prev.filter((entry) => entry.id !== userMsg.id));
      setInput((prev) => (prev.trim() ? prev : message));
      setError(classifyFlowAiError(err, t("flowAgent.failed")));
    } finally {
      setLoading(false);
    }
  };

  const describeOperation = (
    op: FlowAgentOperation,
    resolveLabel: (id: string) => string,
  ): { label: string; detail?: string } => {
    switch (op.type) {
      case "add_node":
        return {
          label: t("flowAgent.ops.addNode", {
            type: t(`media.${op.nodeType}`),
            title: op.title?.trim() || t(`media.${op.nodeType}`),
          }),
          detail: op.prompt || op.text,
        };
      case "connect":
        return {
          label: t("flowAgent.ops.connect", {
            source: resolveLabel(op.source),
            target: resolveLabel(op.target),
          }),
        };
      case "update_text":
        return {
          label: t("flowAgent.ops.updateText", { target: resolveLabel(op.nodeId) }),
          detail: op.text,
        };
      case "update_prompt":
        return {
          label: t("flowAgent.ops.updatePrompt", { target: resolveLabel(op.nodeId) }),
          detail: op.prompt,
        };
    }
  };

  return (
    <aside
      ref={nodeFlowWheelGuard}
      className="nf-flow-agent nodrag nopan nowheel"
      data-flow-agent-drawer="true"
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
            {selectedNodeIds.length > 0
              ? t("flowAgent.selectedContext", { count: selectedNodeIds.length })
              : t("flowAgent.graphContext", { count: document.nodes.length })}
          </span>
        </div>
        <div className="nf-flow-agent-header-actions">
          {messages.length > 0 && (
            <button
              type="button"
              className="nf-flow-agent-icon-btn"
              aria-label={t("flowAgent.clear")}
              title={t("flowAgent.clear")}
              onClick={() => {
                setMessages([]);
                setLastAppliedMessageId(null);
                setError(null);
              }}
            >
              <TrashIcon size={15} aria-hidden />
            </button>
          )}
          <button
            type="button"
            className="nf-flow-agent-icon-btn"
            aria-label={t("flowAgent.close")}
            onClick={() => onOpenChange(false)}
          >
            <XIcon size={16} aria-hidden />
          </button>
        </div>
      </header>

      <div className="nf-flow-agent-body">
        {messages.length === 0 ? (
          <div className="nf-flow-agent-empty">
            <p className="m-0">{t("flowAgent.emptyHint")}</p>
            <div className="nf-flow-agent-starters">
              {starterGoals.map((goal) => (
                <button
                  key={goal}
                  type="button"
                  className="nf-flow-agent-starter"
                  disabled={locked || loading}
                  onClick={() => void submitGoal(goal)}
                >
                  {goal}
                </button>
              ))}
            </div>
          </div>
        ) : (
          messages.map((msg) => {
            const ops = msg.operations ?? [];
            const resolveLabel = buildOperationLabelResolver(document, ops);
            const showUndo = Boolean(
              msg.applied && msg.id === lastAppliedMessageId && onUndo && canUndo,
            );
            return (
              <div key={msg.id} className="nf-flow-agent-msg" data-role={msg.role}>
                <div>{msg.content}</div>
                {ops.length > 0 && (
                  <>
                    <ul className="nf-flow-agent-ops">
                      {ops.map((op, idx) => {
                        const info = describeOperation(op, resolveLabel);
                        return (
                          // Plan operation list order is immutable once emitted.
                          // biome-ignore lint/suspicious/noArrayIndexKey: immutable plan steps
                          <li key={idx} className="nf-flow-agent-op">
                            <span>{info.label}</span>
                            {info.detail && (
                              <span className="nf-flow-agent-op-detail">{info.detail}</span>
                            )}
                          </li>
                        );
                      })}
                    </ul>
                    <div className="nf-flow-agent-plan-actions">
                      {msg.applied ? (
                        <span className="nf-flow-agent-applied-badge">
                          {t("flowAgent.appliedSummary", { count: msg.appliedCount ?? ops.length })}
                        </span>
                      ) : (
                        <Button
                          type="button"
                          size="sm"
                          className="h-7 px-2.5 text-xs"
                          disabled={locked}
                          onClick={() => applyPlanForMessage(msg.id, ops)}
                        >
                          {t("flowAgent.applyPlan")}
                        </Button>
                      )}
                      {showUndo && (
                        <Button
                          type="button"
                          size="sm"
                          className="h-7 px-2.5 text-xs"
                          variant="outline"
                          disabled={locked}
                          onClick={() => handleUndoMessage(msg.id)}
                        >
                          <ArrowCounterClockwiseIcon size={13} aria-hidden />
                          {t("flowAgent.undo")}
                        </Button>
                      )}
                    </div>
                    {msg.warnings && msg.warnings.length > 0 && (
                      <ul className="nf-flow-agent-warnings">
                        {msg.warnings.map((warning, wIdx) => (
                          // biome-ignore lint/suspicious/noArrayIndexKey: static warning list
                          <li key={wIdx}>{warning}</li>
                        ))}
                      </ul>
                    )}
                  </>
                )}
              </div>
            );
          })
        )}

        {error && (
          <div role="alert" className="nf-flow-agent-alert" data-kind={error.kind}>
            <span>{getDrawerAlertMessage(error, t, selfHostMode)}</span>
            {selfHostMode && error.openSettings && (
              <div>
                <Button
                  type="button"
                  size="sm"
                  className="h-7 px-2.5 text-xs"
                  variant="outline"
                  onClick={() => openSettingsModal("byok")}
                >
                  {t("flowAgent.openSettings")}
                </Button>
              </div>
            )}
          </div>
        )}
      </div>

      <footer className="nf-flow-agent-footer">
        <label className="nf-flow-agent-auto">
          <input
            type="checkbox"
            checked={autoApply}
            onChange={(event) => setAutoApply(event.target.checked)}
          />
          <span>{t("flowAgent.autoApply")}</span>
        </label>
        <form
          className="nf-flow-agent-form"
          onSubmit={(event) => {
            event.preventDefault();
            void submitGoal(input);
          }}
        >
          <textarea
            className="nf-flow-agent-input nodrag nopan nowheel"
            value={input}
            maxLength={MAX_PROMPT_LENGTH}
            disabled={locked || loading}
            placeholder={t("flowAgent.placeholder")}
            aria-label={t("flowAgent.placeholder")}
            onChange={(event) => setInput(event.target.value)}
            onKeyDown={(event) => {
              if (isComposingKey(event.nativeEvent)) return;
              if ((event.metaKey || event.ctrlKey) && event.key === "Enter") {
                event.preventDefault();
                void submitGoal(input);
              }
            }}
          />
          <Button type="submit" size="sm" disabled={locked || loading || !input.trim()}>
            {loading ? t("flowAgent.planning") : t("flowAgent.send")}
          </Button>
        </form>
      </footer>
    </aside>
  );
}
