import { SparkleIcon } from "@phosphor-icons/react";
import {
  FLOW_TEXT_AI_MODES,
  type FlowTextAiMode,
  type FlowTextGenerateRequest,
  type FlowTextGenerateResponse,
  type FlowTextStoryboardShot,
  type NodeFlowNode,
} from "@repo/shared";
import { useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import { openSettingsModal } from "@/components/settings/settings-context";
import { Button } from "@/components/ui/button";
import { getNodeFlowNodeSize, isNodeFlowNodeLocked } from "@/lib/node-flow";
import {
  collectUpstreamNodeTexts,
  type FlowAgentApplicableOperation,
} from "@/lib/node-flow-agent-plan";
import { useNodeFlowUI } from "./context";
import {
  classifyFlowAiError,
  type FlowAiErrorState,
  requestFlowTextGenerate,
} from "./flow-ai-client";
import { nodeFlowWheelGuard } from "./wheel-guard";
import "./text-ai-panel.css";

export interface NodeFlowTextAiPanelProps {
  node: NodeFlowNode;
  visible?: boolean;
  /** Optional injection for unit tests without network calls. */
  generateText?: (input: FlowTextGenerateRequest) => Promise<FlowTextGenerateResponse>;
}

type QuickActionKey = "expand" | "storyboard" | "translate_en" | "rewrite";

const QUICK_ACTION_MODES: Record<QuickActionKey, FlowTextAiMode> = {
  expand: "expand",
  storyboard: "storyboard",
  translate_en: "refine",
  rewrite: "refine",
};

type StoryboardShotItem = FlowTextStoryboardShot & { id: string };

export function NodeFlowTextAiPanel({
  node,
  visible = true,
  generateText = requestFlowTextGenerate,
}: NodeFlowTextAiPanelProps) {
  const { t } = useTranslation("nodeFlow");
  const ui = useNodeFlowUI();
  const [mode, setMode] = useState<FlowTextAiMode>("generate");
  const [instruction, setInstruction] = useState("");
  const [shotCount, setShotCount] = useState(4);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<FlowAiErrorState | null>(null);
  const [shots, setShots] = useState<StoryboardShotItem[]>([]);

  const upstreamTexts = useMemo(
    () => collectUpstreamNodeTexts(ui.document, node.id),
    [ui.document, node.id],
  );

  if (node.type !== "text") return null;

  const locked = ui.disabled || isNodeFlowNodeLocked(ui.document, node.id);
  const currentText = node.text ?? "";
  const projectId = ui.projectId ?? "";

  const runGenerate = async (targetMode: FlowTextAiMode, targetInstruction: string) => {
    const trimmed = targetInstruction.trim();
    if (!trimmed || loading || locked || !projectId) return;
    setLoading(true);
    setError(null);
    try {
      const result = await generateText({
        projectId,
        instruction: trimmed,
        mode: targetMode,
        ...(currentText.trim() ? { currentText } : {}),
        upstreamTexts,
        ...(targetMode === "storyboard" ? { shotCount } : {}),
      });
      ui.onUpdateNode(node.id, { text: result.text });
      setShots(
        (result.shots ?? []).map((shot, idx) => ({
          ...shot,
          id: `${idx}-${shot.mediaType}-${shot.title}`,
        })),
      );
    } catch (err) {
      setError(classifyFlowAiError(err, t("textAi.failed")));
    } finally {
      setLoading(false);
    }
  };

  const handleQuickAction = (key: QuickActionKey) => {
    const nextMode = QUICK_ACTION_MODES[key];
    const quickInstruction = t(`textAi.quickPrompts.${key}`);
    setMode(nextMode);
    setInstruction(quickInstruction);
    if (currentText.trim() || upstreamTexts.length > 0) {
      void runGenerate(nextMode, quickInstruction);
    }
  };

  const spawnShots = (items: readonly FlowTextStoryboardShot[]) => {
    if (!items.length || locked) return;
    const ops: FlowAgentApplicableOperation[] = [];
    items.forEach((shot, index) => {
      const refId = `shot-${index + 1}`;
      ops.push({
        type: "add_node",
        refId,
        nodeType: shot.mediaType,
        title: shot.title,
        prompt: shot.prompt,
        column: 0,
        row: index,
      });
      ops.push({
        type: "connect",
        source: node.id,
        target: refId,
      });
    });

    if (ui.onApplyFlowOperations) {
      const size = getNodeFlowNodeSize(node);
      ui.onApplyFlowOperations(ops, {
        anchorOrigin: {
          x: node.position.x + size.width + 120,
          y: node.position.y,
        },
      });
      return;
    }

    for (const shot of items) {
      ui.onBranch(node.id, shot.mediaType);
    }
  };

  const copyShotToText = (shot: FlowTextStoryboardShot) => {
    if (locked) return;
    const snippet = `${shot.title}: ${shot.prompt}`;
    const nextText = currentText.trim() ? `${currentText.trim()}\n\n${snippet}` : snippet;
    ui.onUpdateNode(node.id, { text: nextText });
  };

  return (
    <div
      ref={nodeFlowWheelGuard}
      className="nf-text-ai nodrag nopan nowheel"
      data-text-ai-panel="true"
      data-visible={visible || undefined}
      onPointerDown={(event) => event.stopPropagation()}
    >
      <div className="nf-text-ai-header">
        <div className="nf-text-ai-title">
          <SparkleIcon size={15} weight="fill" aria-hidden />
          <span>{t("textAi.title")}</span>
        </div>
        {upstreamTexts.length > 0 && (
          <span className="nf-text-ai-upstream">
            {t("textAi.upstreamCount", { count: upstreamTexts.length })}
          </span>
        )}
      </div>

      <div className="nf-text-ai-modes" role="tablist" aria-label={t("textAi.modesLabel")}>
        {FLOW_TEXT_AI_MODES.map((item) => (
          <button
            key={item}
            type="button"
            role="tab"
            aria-selected={mode === item}
            data-active={mode === item || undefined}
            className="nf-text-ai-mode-btn"
            disabled={locked || loading}
            onClick={() => setMode(item)}
          >
            {t(`textAi.modes.${item}`)}
          </button>
        ))}
        {mode === "storyboard" && (
          <label className="nf-text-ai-shot-select">
            <span>{t("textAi.shotCount")}</span>
            <select
              value={shotCount}
              disabled={locked || loading}
              aria-label={t("textAi.shotCount")}
              onChange={(event) => setShotCount(Number(event.target.value))}
            >
              {[2, 3, 4, 5, 6, 7, 8].map((count) => (
                <option key={count} value={count}>
                  {count}
                </option>
              ))}
            </select>
          </label>
        )}
      </div>

      <div className="nf-text-ai-chips">
        {(["expand", "storyboard", "translate_en", "rewrite"] as const).map((key) => (
          <button
            key={key}
            type="button"
            className="nf-text-ai-chip"
            disabled={locked || loading}
            onClick={() => handleQuickAction(key)}
          >
            {t(`textAi.quickActions.${key}`)}
          </button>
        ))}
      </div>

      <form
        className="nf-text-ai-form"
        onSubmit={(event) => {
          event.preventDefault();
          void runGenerate(mode, instruction);
        }}
      >
        <textarea
          className="nf-text-ai-input nodrag nopan nowheel"
          value={instruction}
          disabled={locked || loading}
          placeholder={t("textAi.instructionPlaceholder")}
          aria-label={t("textAi.instructionPlaceholder")}
          onChange={(event) => setInstruction(event.target.value)}
          onKeyDown={(event) => {
            if ((event.metaKey || event.ctrlKey) && event.key === "Enter") {
              event.preventDefault();
              void runGenerate(mode, instruction);
            }
          }}
        />
        <Button
          type="submit"
          size="sm"
          disabled={locked || loading || !instruction.trim() || !projectId}
        >
          {loading ? t("textAi.generating") : t("textAi.generate")}
        </Button>
      </form>

      {error && (
        <div
          role="alert"
          className="nf-text-ai-alert"
          data-kind={error.missingKey ? "missing-key" : "error"}
        >
          <span>{error.missingKey ? t("textAi.missingKeyCallout") : error.message}</span>
          {error.missingKey && (
            <div>
              <Button
                type="button"
                size="sm"
                className="h-7 px-2.5 text-xs"
                variant="outline"
                onClick={() => openSettingsModal("account")}
              >
                {t("textAi.openSettings")}
              </Button>
            </div>
          )}
        </div>
      )}

      {shots.length > 0 && (
        <div className="nf-text-ai-shots">
          <div className="nf-text-ai-shots-header">
            <span>{t("textAi.shotsHeader", { count: shots.length })}</span>
            <Button
              type="button"
              size="sm"
              className="h-7 px-2.5 text-xs"
              variant="secondary"
              disabled={locked}
              onClick={() => spawnShots(shots)}
            >
              {t("textAi.spawnAll")}
            </Button>
          </div>
          {shots.map((shot, index) => (
            <div key={shot.id} className="nf-text-ai-shot-card">
              <div className="nf-text-ai-shot-top">
                <span>
                  {index + 1}. {shot.title}
                </span>
                <span className="nf-text-ai-shot-badge">{t(`media.${shot.mediaType}`)}</span>
              </div>
              <p className="nf-text-ai-shot-prompt">{shot.prompt}</p>
              <div className="nf-text-ai-shot-actions">
                <Button
                  type="button"
                  size="sm"
                  className="h-7 px-2 text-xs"
                  variant="ghost"
                  disabled={locked}
                  onClick={() => copyShotToText(shot)}
                >
                  {t("textAi.copyToText")}
                </Button>
                <Button
                  type="button"
                  size="sm"
                  className="h-7 px-2.5 text-xs"
                  variant="outline"
                  disabled={locked}
                  onClick={() => spawnShots([shot])}
                >
                  {t("textAi.spawnNode")}
                </Button>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
