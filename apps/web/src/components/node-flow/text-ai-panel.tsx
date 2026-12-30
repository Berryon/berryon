import {
  ArrowsOutLineVerticalIcon,
  PencilLineIcon,
  SparkleIcon,
  TranslateIcon,
  XIcon,
} from "@phosphor-icons/react";
import {
  type FlowTextAiMode,
  type FlowTextGenerateRequest,
  type FlowTextGenerateResponse,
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
import { AddApiKeyButton } from "@/components/settings/add-api-key-button";
import { openSettingsModal } from "@/components/settings/settings-context";
import { Button } from "@/components/ui/button";
import { Shimmer } from "@/components/ui/shimmer";
import { env } from "@/env";
import { ApiError } from "@/lib/api";
import { getApiKeyNeed, showApiKeyToast } from "@/lib/api-keys";
import { useCostLabel } from "@/lib/billing-display";
import { selectDesktopCloud, useDesktopAccountStore } from "@/lib/desktop-account";
import { isNodeFlowNodeLocked } from "@/lib/node-flow";
import { collectUpstreamNodeImages, collectUpstreamNodeTexts } from "@/lib/node-flow-agent-plan";
import { ComposerFooter, ComposerSubmit } from "./composer-footer";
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
} as const satisfies Record<string, { mode: FlowTextAiMode; icon: typeof SparkleIcon }>;
type TextAction = keyof typeof TEXT_ACTIONS;

const MAX_INSTRUCTION_LENGTH = 4_000;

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

  const [action, setAction] = useState<TextAction | null>(null);
  const [instruction, setInstruction] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<FlowAiErrorState | null>(null);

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
      });
      if (liveTextRef.current === startingText) {
        ui.onUpdateNode(node.id, { text: result.text });
      }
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
    setInstruction(next && next !== "write" ? t(`textAi.quickPrompts.${next}`) : "");
  };

  return {
    action,
    choose,
    instruction,
    setInstruction,
    loading,
    locked,
    error: error && getAlertMessage(error, t, selfHostMode),
    missingKey: Boolean(selfHostMode && error?.missingKey),
    openSettings: Boolean(selfHostMode && error?.openSettings),
    need: error?.need ?? null,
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
      <ComposerFooter>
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
