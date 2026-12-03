import { ArrowUpIcon, AtIcon, FilmStripIcon, ImageIcon, SquareIcon } from "@phosphor-icons/react";
import { useTranslation } from "react-i18next";
import { BerryOrbit } from "@/components/common/berryon-loader";
import { MoodboardPicker } from "@/components/moodboards/moodboard-picker";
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
  referenceCount?: number;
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
  referenceCount = 0,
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
  const SendIcon = {
    agent: ArrowUpIcon,
    "generate-image": ImageIcon,
    "generate-video": FilmStripIcon,
  }[chatComposerMode];
  const { t } = useTranslation("canvas");

  return (
    <div className="flex items-center justify-between gap-2 px-3 pb-3 pt-1">
      <div className="flex min-w-0 items-center gap-1 overflow-hidden">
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
        {isDirectMode && !isWorking ? (
          <DirectGenerationSettings
            mediaMode={chatComposerMode === "generate-video" ? "video" : "image"}
            hasReferenceImages={hasReferenceImages}
            referenceCount={referenceCount}
          />
        ) : null}
        {isAgentMode ? <ChatModelPreferences /> : null}
        {isWorking ? (
          <button
            type="button"
            onClick={onInterrupt}
            className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-primary text-primary-foreground transition-colors hover:bg-primary/90 focus-visible:outline-hidden focus-visible:ring-1 focus-visible:ring-ring"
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
            className="relative grid h-8 w-8 shrink-0 place-items-center overflow-hidden rounded-full bg-primary text-primary-foreground transition-colors hover:bg-primary/90 focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-40"
            aria-label={t("chat.sendMessage")}
          >
            {isSubmitting ? (
              <BerryOrbit className="relative z-1 size-5" />
            ) : (
              <SendIcon
                className="relative z-1 h-5 w-5"
                weight={isAgentMode ? "regular" : "bold"}
              />
            )}
          </button>
        )}
      </div>
    </div>
  );
}
