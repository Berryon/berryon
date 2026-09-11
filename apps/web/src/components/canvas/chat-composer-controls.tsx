import { ArrowUpIcon, AtIcon, SpinnerGapIcon, SquareIcon } from "@phosphor-icons/react";
import { useTranslation } from "react-i18next";
import { MoodboardPicker } from "@/components/moodboards/moodboard-picker";
import { LiquidMetalSurface } from "@/components/ui/liquid-metal-surface";
import { useAgentStore } from "@/stores/use-agent-store";
import { useAIStore } from "@/stores/use-ai-store";
import { ComposerReferenceMenu } from "./chat-composer-references";
import { ChatModeSwitch } from "./chat-mode-switch";
import { ChatModelPreferences } from "./chat-model-preferences";
import { DirectGenerationSettings } from "./direct-generation-settings";
import { PromptLibraryPopover } from "./prompt-library-popover";

interface ComposerControlRowProps {
  currentPrompt: string;
  hasReferenceImages: boolean;
  referenceDisabled: boolean;
  canUseSelectedCanvasImages: boolean;
  onInsertMentionTrigger: () => void;
  onInsertPrompt: (prompt: string) => void;
  onUploadReference: () => void;
  onPickReferenceFromCanvas: () => void;
  onUseSelectedCanvasReferences: () => void;
  isWorking: boolean;
  isSubmitting: boolean;
  canSend: boolean;
  onSend: () => void;
  onInterrupt: () => void;
}

export function ComposerControlRow({
  currentPrompt,
  hasReferenceImages,
  referenceDisabled,
  canUseSelectedCanvasImages,
  onInsertMentionTrigger,
  onInsertPrompt,
  onUploadReference,
  onPickReferenceFromCanvas,
  onUseSelectedCanvasReferences,
  isWorking,
  isSubmitting,
  canSend,
  onSend,
  onInterrupt,
}: ComposerControlRowProps) {
  const projectId = useAIStore((s) => s.projectId);
  const chatComposerMode = useAgentStore((s) => s.chatComposerMode);
  const isAgentMode = chatComposerMode === "agent";
  const isDirectMode =
    chatComposerMode === "generate-image" || chatComposerMode === "generate-video";
  const { t } = useTranslation("canvas");

  return (
    <div className="flex items-center justify-between gap-3 px-3 pb-3 pt-1">
      <div className="flex min-w-0 items-center gap-1.5 overflow-hidden">
        <ChatModeSwitch disabled={isWorking || isSubmitting} />
        <PromptLibraryPopover currentPrompt={currentPrompt} onInsertPrompt={onInsertPrompt} />
        <button
          type="button"
          disabled={referenceDisabled}
          onClick={onInsertMentionTrigger}
          className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-muted/70 text-muted-foreground transition-colors hover:bg-accent hover:text-foreground focus-visible:outline-hidden focus-visible:ring-1 focus-visible:ring-ring disabled:opacity-40"
          aria-label={t("chat.mentionReference")}
          title={t("chat.mentionReference")}
        >
          <AtIcon className="h-4 w-4" weight="bold" />
        </button>
        <ComposerReferenceMenu
          disabled={referenceDisabled}
          canUseSelectedCanvasImages={canUseSelectedCanvasImages}
          onUpload={onUploadReference}
          onPickFromCanvas={onPickReferenceFromCanvas}
          onUseSelectedCanvasImages={onUseSelectedCanvasReferences}
        />
        <MoodboardPicker
          projectId={projectId}
          variant="composer"
          className="h-8 w-8 rounded-full bg-muted/70 p-0"
        />
      </div>
      <div className="ml-auto flex shrink-0 items-center justify-end gap-1.5">
        {isDirectMode ? (
          <DirectGenerationSettings
            mediaMode={chatComposerMode === "generate-video" ? "video" : "image"}
            hasReferenceImages={hasReferenceImages}
          />
        ) : null}
        {isAgentMode ? <ChatModelPreferences /> : null}
        {isWorking ? (
          <button
            type="button"
            onClick={onInterrupt}
            className="grid h-11 w-11 shrink-0 place-items-center rounded-full bg-muted text-foreground transition-colors hover:bg-accent focus-visible:outline-hidden focus-visible:ring-1 focus-visible:ring-ring"
            aria-label={t("chat.stopGeneration")}
          >
            <SquareIcon className="h-4 w-4" weight="fill" />
          </button>
        ) : (
          <button
            type="button"
            onClick={onSend}
            disabled={!canSend}
            aria-busy={isSubmitting || undefined}
            className="liquid-metal-button relative grid h-11 w-11 shrink-0 place-items-center overflow-hidden rounded-full focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background disabled:opacity-45"
            aria-label={t("chat.sendMessage")}
          >
            <LiquidMetalSurface active={canSend} />
            {isSubmitting ? (
              <SpinnerGapIcon className="relative z-1 h-5 w-5 animate-spin" />
            ) : (
              <ArrowUpIcon className="relative z-1 h-5 w-5" />
            )}
          </button>
        )}
      </div>
    </div>
  );
}
