import { SparkleIcon } from "@phosphor-icons/react";
import {
  FLOW_TEXT_AI_MODES,
  type FlowAgentOperation,
  type FlowTextAiMode,
  type FlowTextGenerateRequest,
  type FlowTextGenerateResponse,
  type FlowTextStoryboardShot,
  type NodeFlowNode,
  quoteFlowTextMicroUsd,
} from "@repo/shared";
import { useMemo, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { AddApiKeyButton } from "@/components/settings/add-api-key-button";
import { openSettingsModal } from "@/components/settings/settings-context";
import { Button } from "@/components/ui/button";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { env } from "@/env";
import { ApiError } from "@/lib/api";
import { getApiKeyNeed, showApiKeyToast } from "@/lib/api-keys";
import { isComposingKey } from "@/lib/ime-keyboard";
import { getNodeFlowNodeSize, isNodeFlowNodeLocked } from "@/lib/node-flow";
import { collectUpstreamNodeImages, collectUpstreamNodeTexts } from "@/lib/node-flow-agent-plan";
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
  /** Overrides VITE_SELF_HOST_MODE for unit tests. */
  selfHostMode?: boolean;
}

type QuickActionKey = "expand" | "storyboard" | "translate_en" | "rewrite";

const QUICK_ACTION_MODES: Record<QuickActionKey, FlowTextAiMode> = {
  expand: "expand",
  storyboard: "storyboard",
  translate_en: "refine",
  rewrite: "refine",
};

const MAX_INSTRUCTION_LENGTH = 4_000;
const SPAWN_ROW_STEP = 340;
const SPAWN_COL_OFFSET = 120;

type StoryboardShotItem = FlowTextStoryboardShot & { id: string };

function findNonOverlappingSpawnOrigin(
  anchorNode: NodeFlowNode,
  nodes: readonly NodeFlowNode[],
  extraRows: number,
): { x: number; y: number } {
  const anchorSize = getNodeFlowNodeSize(anchorNode);
  const anchorX = anchorNode.position.x + anchorSize.width + SPAWN_COL_OFFSET;
  let candidateY = anchorNode.position.y + extraRows * SPAWN_ROW_STEP;

  for (let step = 0; step < 50; step += 1) {
    const overlaps = nodes.some((existing) => {
      if (existing.id === anchorNode.id) return false;
      const size = getNodeFlowNodeSize(existing);
      const horizontalOverlap =
        existing.position.x < anchorX + 360 && existing.position.x + size.width > anchorX - 40;
      const verticalOverlap =
        existing.position.y < candidateY + 280 &&
        existing.position.y + size.height > candidateY - 40;
      return horizontalOverlap && verticalOverlap;
    });
    if (!overlaps) break;
    candidateY += SPAWN_ROW_STEP;
  }

  return { x: anchorX, y: candidateY };
}

function getAlertMessage(
  error: FlowAiErrorState,
  t: (key: string) => string,
  selfHostMode: boolean,
): string {
  if (selfHostMode && error.missingKey) return t("textAi.missingKeyCallout");
  if (selfHostMode && error.authFailed) return t("textAi.authFailedCallout");
  return error.message;
}

export function NodeFlowTextAiPanel({
  node,
  visible = true,
  generateText = requestFlowTextGenerate,
  selfHostMode = env.VITE_SELF_HOST_MODE,
}: NodeFlowTextAiPanelProps) {
  const { t } = useTranslation("nodeFlow");
  const ui = useNodeFlowUI();
  const applyOperationsRef = useRef(ui.onApplyFlowOperations);
  applyOperationsRef.current = ui.onApplyFlowOperations;

  const [mode, setMode] = useState<FlowTextAiMode>("generate");
  const [instruction, setInstruction] = useState("");
  const [shotCount, setShotCount] = useState(4);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<FlowAiErrorState | null>(null);
  const [shots, setShots] = useState<StoryboardShotItem[]>([]);
  const pendingSpawnRef = useRef<{ nodesRef: unknown; extraRows: number }>({
    nodesRef: ui.document.nodes,
    extraRows: 0,
  });

  if (pendingSpawnRef.current.nodesRef !== ui.document.nodes) {
    pendingSpawnRef.current = { nodesRef: ui.document.nodes, extraRows: 0 };
  }

  const upstreamTexts = useMemo(
    () => collectUpstreamNodeTexts(ui.document, node.id),
    [ui.document, node.id],
  );
  const upstreamImages = useMemo(
    () => collectUpstreamNodeImages(ui.document, node.id),
    [ui.document, node.id],
  );

  const currentText = node.text ?? "";
  const liveTextRef = useRef(currentText);
  liveTextRef.current = currentText;

  if (node.type !== "text") return null;

  const locked = ui.disabled || isNodeFlowNodeLocked(ui.document, node.id);
  const projectId = ui.projectId ?? "";
  const approvedMicroUsd = selfHostMode ? undefined : quoteFlowTextMicroUsd(upstreamImages.length);

  const runGenerate = async (targetMode: FlowTextAiMode, targetInstruction: string) => {
    const trimmed = targetInstruction.trim();
    if (!trimmed || loading || locked || !projectId) return;
    const startingText = currentText;
    setLoading(true);
    setError(null);
    try {
      const result = await generateText({
        ...(approvedMicroUsd !== undefined && { approvedMicroUsd }),
        projectId,
        instruction: trimmed,
        mode: targetMode,
        ...(startingText.trim() ? { currentText: startingText } : {}),
        upstreamTexts,
        upstreamImages,
        ...(targetMode === "storyboard" ? { shotCount } : {}),
      });
      if (liveTextRef.current === startingText) {
        ui.onUpdateNode(node.id, { text: result.text });
      }
      setShots(
        (result.shots ?? []).map((shot, idx) => ({
          ...shot,
          id: `${idx}-${shot.mediaType}-${shot.title}`,
        })),
      );
    } catch (err) {
      const failure = classifyFlowAiError(err, t("textAi.failed"));
      if (err instanceof ApiError && err.code === "QUOTE_CHANGED") {
        failure.message = t("refreshPrice");
      }
      setError(failure);
      if (selfHostMode && err instanceof ApiError && getApiKeyNeed(err.code))
        showApiKeyToast("chat");
    } finally {
      setLoading(false);
    }
  };

  const handleQuickAction = (key: QuickActionKey) => {
    const nextMode = QUICK_ACTION_MODES[key];
    const quickInstruction = t(`textAi.quickPrompts.${key}`);
    setMode(nextMode);
    setInstruction(quickInstruction);
  };

  const spawnShots = (items: readonly FlowTextStoryboardShot[]) => {
    if (!items.length || locked) return;
    const ops: FlowAgentOperation[] = items.map((shot, index) => ({
      type: "add_node",
      refId: `shot-${index + 1}`,
      nodeType: shot.mediaType,
      title: shot.title,
      prompt: shot.prompt,
      column: 0,
      row: index,
    }));

    const applyOperations = applyOperationsRef.current;
    if (applyOperations) {
      const anchorOrigin = findNonOverlappingSpawnOrigin(
        node,
        ui.document.nodes,
        pendingSpawnRef.current.extraRows,
      );
      pendingSpawnRef.current.extraRows += items.length;
      applyOperations(ops, { anchorOrigin });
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

      <div className="nf-text-ai-modes">
        <Tabs
          value={mode}
          onValueChange={(value) => setMode(value as FlowTextAiMode)}
          className="flex-1"
        >
          <TabsList
            aria-label={t("textAi.modesLabel")}
            className="h-auto flex-wrap justify-start gap-1.5 bg-transparent p-0"
          >
            {FLOW_TEXT_AI_MODES.map((item) => (
              <TabsTrigger
                key={item}
                value={item}
                disabled={locked || loading}
                className="h-6.5 rounded-full border border-white/10 bg-white/5 px-2.5 py-0 text-xs font-normal text-neutral-300 hover:bg-white/10 data-[state=active]:border-white/35 data-[state=active]:bg-neutral-100 data-[state=active]:font-medium data-[state=active]:text-neutral-900"
              >
                {t(`textAi.modes.${item}`)}
              </TabsTrigger>
            ))}
          </TabsList>
        </Tabs>

        {mode === "storyboard" && (
          <div className="nf-text-ai-shot-select">
            <span>{t("textAi.shotCount")}</span>
            <Select
              value={String(shotCount)}
              disabled={locked || loading}
              onValueChange={(value) => setShotCount(Number(value))}
            >
              <SelectTrigger
                className="h-6.5 w-auto gap-1.5 rounded-lg border-white/15 bg-[#101010] px-2 text-xs text-neutral-100 shadow-none"
                aria-label={t("textAi.shotCount")}
              >
                <SelectValue />
              </SelectTrigger>
              <SelectContent ref={nodeFlowWheelGuard} className="nodrag nopan nowheel">
                {[2, 3, 4, 5, 6, 7, 8].map((count) => (
                  <SelectItem key={count} value={String(count)}>
                    {count}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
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

      <span className="nf-text-ai-upstream">
        {approvedMicroUsd === undefined
          ? t("textAi.providerCost")
          : t("textAi.cloudCost", {
              cost: `$${(approvedMicroUsd / 1_000_000).toFixed(4)}`,
            })}
      </span>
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
          maxLength={MAX_INSTRUCTION_LENGTH}
          disabled={locked || loading}
          placeholder={t("textAi.instructionPlaceholder")}
          aria-label={t("textAi.instructionPlaceholder")}
          onChange={(event) => setInstruction(event.target.value)}
          onKeyDown={(event) => {
            if (isComposingKey(event.nativeEvent)) return;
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
        <div role="alert" className="nf-text-ai-alert" data-kind={error.kind}>
          <span>{getAlertMessage(error, t, selfHostMode)}</span>
          {selfHostMode && error.openSettings && (
            <div>
              {error.missingKey ? (
                <AddApiKeyButton className="h-7" />
              ) : (
                <Button
                  type="button"
                  size="sm"
                  className="h-7 px-2.5 text-xs"
                  variant="outline"
                  onClick={() => openSettingsModal("byok")}
                >
                  {t("textAi.openSettings")}
                </Button>
              )}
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
