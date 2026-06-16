import { MoodboardPicker } from "@/components/moodboards/moodboard-picker";
import { useAgentStore } from "@/stores/use-agent-store";
import { useAIStore } from "@/stores/use-ai-store";
import { PaperPlaneTiltIcon, SquareIcon } from "@phosphor-icons/react";
import { useTranslation } from "react-i18next";
import { ComposerReferenceMenu } from "./chat-composer-references";
import { ModelSelect } from "./model-select";

interface ComposerControlRowProps {
  referenceDisabled: boolean;
  canUseSelectedCanvasImages: boolean;
  onUploadReference: () => void;
  onPickReferenceFromCanvas: () => void;
  onUseSelectedCanvasReferences: () => void;
  isWorking: boolean;
  canSend: boolean;
  onSend: () => void;
  onInterrupt: () => void;
}

export function ComposerControlRow({
  referenceDisabled,
  canUseSelectedCanvasImages,
  onUploadReference,
  onPickReferenceFromCanvas,
  onUseSelectedCanvasReferences,
  isWorking,
  canSend,
  onSend,
  onInterrupt,
}: ComposerControlRowProps) {
  const {
    chatMediaMode,
    setChatMediaMode,
    chatImageModel,
    setChatImageModel,
    chatVideoModel,
    setChatVideoModel,
    chatAutoModel,
    setChatAutoModel,
  } = useAgentStore();
  const projectId = useAIStore((s) => s.projectId);
  const { t } = useTranslation("canvas");

  return (
    <div className="flex items-center justify-between gap-2 px-3 pb-3 pt-1">
      <div className="flex min-w-0 flex-1 items-center gap-1.5 overflow-hidden">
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
          className="h-8 max-w-[132px] rounded-full bg-muted/70 px-2.5 text-xs"
        />
      </div>
      <div className="flex shrink-0 items-center justify-end gap-1.5">
        {chatAutoModel ? (
          <button
            type="button"
            onClick={() => setChatAutoModel(false)}
            className="flex h-8 shrink-0 items-center gap-1.5 rounded-full bg-muted/70 px-2.5 text-xs font-medium text-foreground transition-colors hover:bg-accent"
          >
            <span className="inline-block h-2 w-2 shrink-0 rounded-full bg-foreground" />
            <span className="whitespace-nowrap">{t("chat.autoModel")}</span>
          </button>
        ) : (
          <ModelSelect
            className="h-8 w-[176px] max-w-[42vw] min-w-0 justify-between rounded-full border-transparent bg-muted/70 text-xs"
            autoOption={{
              label: t("chat.autoModel"),
              onSelect: () => setChatAutoModel(true),
            }}
            mediaMode={chatMediaMode}
            currentModel={chatImageModel}
            currentVideoModel={chatVideoModel}
            onModelChange={setChatImageModel}
            onVideoModelChange={setChatVideoModel}
            onMediaModeChange={setChatMediaMode}
          />
        )}
        {isWorking ? (
          <button
            type="button"
            onClick={onInterrupt}
            className="grid h-11 w-11 shrink-0 place-items-center rounded-[16px] bg-muted text-foreground transition-colors hover:bg-accent focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
            aria-label={t("chat.stopGeneration")}
          >
            <SquareIcon className="h-4 w-4" weight="fill" />
          </button>
        ) : (
          <button
            type="button"
            onClick={onSend}
            disabled={!canSend}
            className="grid h-11 w-11 shrink-0 place-items-center rounded-[16px] bg-primary text-primary-foreground transition-colors hover:bg-primary/90 focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring disabled:bg-muted disabled:text-muted-foreground disabled:opacity-70"
            aria-label={t("chat.sendMessage")}
          >
            <PaperPlaneTiltIcon className="h-4 w-4" />
          </button>
        )}
      </div>
    </div>
  );
}
