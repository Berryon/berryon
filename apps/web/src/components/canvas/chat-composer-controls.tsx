import { MoodboardPicker } from "@/components/moodboards/moodboard-picker";
import { useAgentStore } from "@/stores/use-agent-store";
import { useAIStore } from "@/stores/use-ai-store";
import { useTranslation } from "react-i18next";
import { ComposerReferenceMenu } from "./chat-composer-references";
import { ModelSelect } from "./model-select";

interface ComposerControlRowProps {
  referenceDisabled: boolean;
  canUseSelectedCanvasImages: boolean;
  onUploadReference: () => void;
  onPickReferenceFromCanvas: () => void;
  onUseSelectedCanvasReferences: () => void;
}

export function ComposerControlRow({
  referenceDisabled,
  canUseSelectedCanvasImages,
  onUploadReference,
  onPickReferenceFromCanvas,
  onUseSelectedCanvasReferences,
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
    <div className="flex items-center justify-between gap-2 border-t border-border/60 px-1 pt-2">
      <div className="flex min-w-0 items-center gap-1.5">
        <ComposerReferenceMenu
          disabled={referenceDisabled}
          canUseSelectedCanvasImages={canUseSelectedCanvasImages}
          onUpload={onUploadReference}
          onPickFromCanvas={onPickReferenceFromCanvas}
          onUseSelectedCanvasImages={onUseSelectedCanvasReferences}
        />
        <MoodboardPicker projectId={projectId} variant="composer" />
      </div>
      <div className="flex min-w-0 items-center justify-end gap-1.5">
        <button
          type="button"
          onClick={() => setChatAutoModel(!chatAutoModel)}
          className={`flex h-7 shrink-0 items-center gap-1.5 rounded-md px-2 text-[11px] font-medium transition-colors ${
            chatAutoModel
              ? "bg-foreground/10 text-foreground"
              : "bg-transparent text-muted-foreground hover:text-foreground"
          }`}
        >
          <span
            className={`inline-block h-2 w-2 rounded-full transition-colors ${
              chatAutoModel ? "bg-foreground" : "bg-muted-foreground/50"
            }`}
          />
          {t("chat.autoModel")}
        </button>
        {!chatAutoModel && (
          <ModelSelect
            className="min-w-0 justify-between border-transparent bg-muted/70 text-[11px]"
            mediaMode={chatMediaMode}
            currentModel={chatImageModel}
            currentVideoModel={chatVideoModel}
            onModelChange={setChatImageModel}
            onVideoModelChange={setChatVideoModel}
            onMediaModeChange={setChatMediaMode}
          />
        )}
      </div>
    </div>
  );
}
