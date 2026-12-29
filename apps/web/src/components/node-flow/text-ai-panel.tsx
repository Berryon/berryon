import {
  ArrowsOutLineVerticalIcon,
  FilmSlateIcon,
  PencilLineIcon,
  SparkleIcon,
  TranslateIcon,
  XIcon,
} from "@phosphor-icons/react";
import {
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
import {
  ComposerPromptWell,
  ComposerSheen,
  FloatingToolbarButton,
  floatingComposerClass,
} from "@/components/canvas/floating-surface";
import { PillGroup } from "@/components/canvas/settings-panel";
import { AddApiKeyButton } from "@/components/settings/add-api-key-button";
import { openSettingsModal } from "@/components/settings/settings-context";
import { Button } from "@/components/ui/button";
import { Shimmer } from "@/components/ui/shimmer";
import { env } from "@/env";
import { ApiError } from "@/lib/api";
import { getApiKeyNeed, showApiKeyToast } from "@/lib/api-keys";
import { useCostLabel } from "@/lib/billing-display";
import { selectDesktopCloud, useDesktopAccountStore } from "@/lib/desktop-account";
import { getNodeFlowNodeSize, isNodeFlowNodeLocked } from "@/lib/node-flow";
import { collectUpstreamNodeImages, collectUpstreamNodeTexts } from "@/lib/node-flow-agent-plan";
import { ComposerFooter, ComposerSubmit } from "./composer-footer";
import { ComposerSettings, SettingsSection } from "./composer-settings";
import { useNodeFlowUI } from "./context";
import {
  classifyFlowAiError,
  type FlowAiErrorState,
  requestFlowTextGenerate,
} from "./flow-ai-client";
import { useSelectionFrame } from "./selected-node-frame";
import { submitOnEnter } from "./submit-on-enter";

export interface NodeFlowTextAiPanelProps {
  node: NodeFlowNode;
  visible?: boolean;
  /** Optional injection for unit tests without network calls. */
  generateText?: (input: FlowTextGenerateRequest) => Promise<FlowTextGenerateResponse>;
  /** Overrides VITE_SELF_HOST_MODE for unit tests. */
  selfHostMode?: boolean;
}

const TEXT_ACTIONS = {
  write: { mode: "generate", icon: SparkleIcon },
  expand: { mode: "expand", icon: ArrowsOutLineVerticalIcon },
  rewrite: { mode: "refine", icon: PencilLineIcon },
  translate_en: { mode: "refine", icon: TranslateIcon },
  storyboard: { mode: "storyboard", icon: FilmSlateIcon },
} as const satisfies Record<string, { mode: FlowTextAiMode; icon: typeof SparkleIcon }>;
type TextAction = keyof typeof TEXT_ACTIONS;
const SHOT_COUNTS = [2, 3, 4, 5, 6, 7, 8] as const;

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

export function useTextAi({
  node,
  generateText = requestFlowTextGenerate,
  selfHostMode = env.VITE_SELF_HOST_MODE,
}: Omit<NodeFlowTextAiPanelProps, "visible">) {
  const { t } = useTranslation("nodeFlow");
  const ui = useNodeFlowUI();
  const applyOperationsRef = useRef(ui.onApplyFlowOperations);
  applyOperationsRef.current = ui.onApplyFlowOperations;

  const [action, setAction] = useState<TextAction | null>(null);
  const [instruction, setInstruction] = useState("");
  const [shotCount, setShotCount] = useState<(typeof SHOT_COUNTS)[number]>(4);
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

  const locked = ui.disabled || isNodeFlowNodeLocked(ui.document, node.id);
  const projectId = ui.projectId ?? "";
  const cloud = useDesktopAccountStore(selectDesktopCloud);
  const approvedMicroUsd = selfHostMode ? undefined : quoteFlowTextMicroUsd(upstreamImages.length);

  const mode = action && TEXT_ACTIONS[action].mode;
  const canRun = Boolean(mode && instruction.trim() && projectId && !loading && !locked);
  const run = async () => {
    const targetMode = mode;
    const trimmed = instruction.trim();
    if (!targetMode || !canRun) return;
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
      if (failure.need) showApiKeyToast(failure.need);
      else if (selfHostMode && err instanceof ApiError && getApiKeyNeed(err.code))
        showApiKeyToast("chat");
    } finally {
      setLoading(false);
    }
  };

  const choose = (next: TextAction | null) => {
    setAction(next);
    setError(null);
    setShots([]);
    setInstruction(next && next !== "write" ? t(`textAi.quickPrompts.${next}`) : "");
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

  return {
    action,
    choose,
    instruction,
    setInstruction,
    shotCount,
    setShotCount,
    loading,
    locked,
    error: error && getAlertMessage(error, t, selfHostMode),
    missingKey: Boolean(selfHostMode && error?.missingKey),
    openSettings: Boolean(selfHostMode && error?.openSettings),
    need: error?.need ?? null,
    shots,
    spawnShots,
    approvedMicroUsd,
    usageBased: selfHostMode && cloud,
    canRun,
    run,
  };
}

type TextAi = ReturnType<typeof useTextAi>;

export function TextAiActions({ ai }: { ai: TextAi }) {
  const { t } = useTranslation("nodeFlow");
  const { compact } = useSelectionFrame();
  return (Object.keys(TEXT_ACTIONS) as TextAction[]).map((key) => {
    const Icon = TEXT_ACTIONS[key].icon;
    return (
      <FloatingToolbarButton
        key={key}
        data-text-action={key}
        label={t(`textAi.quickActions.${key}`)}
        icon={<Icon className="h-4 w-4" />}
        compact={compact}
        aria-pressed={ai.action === key}
        className={ai.action === key ? "bg-accent" : undefined}
        disabled={ai.locked || ai.loading}
        onClick={() => ai.choose(ai.action === key ? null : key)}
      />
    );
  });
}

export function TextAiComposer({ ai }: { ai: TextAi }) {
  const { t } = useTranslation("nodeFlow");
  const costLabel = useCostLabel();
  if (!ai.action) return null;
  const price = ai.approvedMicroUsd === undefined ? null : costLabel(ai.approvedMicroUsd);
  const label = t(`textAi.quickActions.${ai.action}`);
  const close = t("close");
  return (
    <div className={floatingComposerClass} data-node-composer data-text-ai-composer={ai.action}>
      <ComposerSheen />
      <div
        data-composer-title
        className="relative flex h-10 items-center justify-between pr-2 pl-3.5"
      >
        <span className="text-xs font-medium">{label}</span>
        <button
          type="button"
          className="grid size-7 place-items-center rounded-[7px] text-muted-foreground transition-colors hover:bg-accent/80 hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          aria-label={close}
          title={close}
          onClick={() => ai.choose(null)}
        >
          <XIcon className="size-3.5" />
        </button>
      </div>
      <ComposerPromptWell>
        <textarea
          // biome-ignore lint/a11y/noAutofocus: picking an action is a request to edit its instruction.
          autoFocus
          className="block max-h-40 min-h-[60px] w-full resize-none bg-transparent text-sm leading-relaxed text-foreground outline-hidden placeholder:text-muted-foreground"
          value={ai.instruction}
          maxLength={MAX_INSTRUCTION_LENGTH}
          disabled={ai.locked || ai.loading}
          placeholder={t("textAi.instructionPlaceholder")}
          aria-label={label}
          onChange={(event) => ai.setInstruction(event.target.value)}
          onKeyDown={(event) => submitOnEnter(event, () => void ai.run())}
        />
      </ComposerPromptWell>
      {ai.error && (
        <div
          role="alert"
          className="flex flex-wrap items-center gap-2 px-3.5 pt-1 text-xs text-destructive"
        >
          <span className="min-w-0 flex-1 basis-48">{ai.error}</span>
          {ai.need && <AddApiKeyButton need={ai.need} className="h-7" />}
          {ai.missingKey && <AddApiKeyButton className="h-7" />}
          {ai.openSettings && !ai.missingKey && (
            <Button
              type="button"
              size="sm"
              variant="outline"
              className="h-7 px-2.5 text-xs text-foreground"
              onClick={() => openSettingsModal("byok")}
            >
              {t("textAi.openSettings")}
            </Button>
          )}
        </div>
      )}
      {ai.shots.length > 0 && (
        <div className="px-3.5 pt-1">
          <ol className="max-h-40 overflow-y-auto overscroll-contain">
            {ai.shots.map((shot, index) => (
              <li key={shot.id} className="flex gap-2.5 py-1.5 text-xs">
                <span className="w-4 shrink-0 text-right text-muted-foreground tabular-nums">
                  {index + 1}
                </span>
                <span className="min-w-0">
                  <span className="font-medium">{shot.title}</span>
                  <span className="line-clamp-2 text-muted-foreground">{shot.prompt}</span>
                </span>
              </li>
            ))}
          </ol>
          <Button
            type="button"
            size="sm"
            variant="outline"
            className="my-1.5 h-8 rounded-full px-3 text-xs"
            disabled={ai.locked}
            onClick={() => {
              ai.spawnShots(ai.shots);
              ai.choose(null);
            }}
          >
            {t("textAi.spawnAll", { count: ai.shots.length })}
          </Button>
        </div>
      )}
      <ComposerFooter>
        {ai.action === "storyboard" && (
          <ComposerSettings
            label={t("textAi.shotCount")}
            summary={t("textAi.shots", { count: ai.shotCount })}
            disabled={ai.locked || ai.loading}
          >
            <SettingsSection label={t("textAi.shotCount")}>
              <PillGroup options={SHOT_COUNTS} value={ai.shotCount} onChange={ai.setShotCount} />
            </SettingsSection>
          </ComposerSettings>
        )}
        {ai.loading && (
          <Shimmer role="status" className="text-xs text-muted-foreground">
            {t("textAi.generating")}
          </Shimmer>
        )}
        <span className="flex-1" />
        {ai.usageBased && (
          <span className="text-xs text-muted-foreground">{t("textAi.usageBased")}</span>
        )}
        <ComposerSubmit
          kind="run"
          label={price ? `${t("textAi.generate")} · ${price}` : t("textAi.generate")}
          price={price}
          disabled={!ai.canRun}
          busy={ai.loading}
          onClick={() => void ai.run()}
        />
      </ComposerFooter>
    </div>
  );
}

export function NodeFlowTextAiPanel({ visible = true, ...props }: NodeFlowTextAiPanelProps) {
  const ai = useTextAi(props);
  if (!visible || props.node.type !== "text") return null;
  return (
    <div>
      <div className="flex">
        <TextAiActions ai={ai} />
      </div>
      <TextAiComposer ai={ai} />
    </div>
  );
}
