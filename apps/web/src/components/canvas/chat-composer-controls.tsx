import {
  ArrowUpIcon,
  AtIcon,
  CursorClickIcon,
  FilmStripIcon,
  GridFourIcon,
  ImageIcon,
  ImagesIcon,
  PlusIcon,
  PuzzlePieceIcon,
  SquareIcon,
  TextAaIcon,
  UploadSimpleIcon,
} from "@phosphor-icons/react";
import { type ReactNode, useRef } from "react";
import { useTranslation } from "react-i18next";
import { BerryOrbit } from "@/components/common/berryon-loader";
import { MoodboardPicker } from "@/components/moodboards/moodboard-picker";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { useAgentStore } from "@/stores/use-agent-store";
import { useAIStore } from "@/stores/use-ai-store";
import { useMoodboardStore } from "@/stores/use-moodboard-store";
import { ChatModeSwitch } from "./chat-mode-switch";
import { ChatModelPreferences } from "./chat-model-preferences";
import { DirectGenerationSettings } from "./direct-generation-settings";
import { PromptLibraryPopover } from "./prompt-library-popover";

interface ComposerControlRowProps {
  currentPrompt: string;
  hasReferenceImages: boolean;
  referenceCount?: number;
  referenceDisabled: boolean;
  skillsDisabled?: boolean;
  canUseSelectedCanvasImages: boolean;
  onInsertMentionTrigger: () => void;
  onInsertPrompt: (prompt: string) => void;
  onOpenSkills?: () => void;
  onUploadReference: () => void;
  onPickReferenceFromCanvas: () => void;
  onUseSelectedCanvasReferences: () => void;
  skillPickerSlot?: ReactNode;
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
  skillsDisabled = false,
  canUseSelectedCanvasImages,
  onInsertMentionTrigger,
  onInsertPrompt,
  onOpenSkills = () => undefined,
  onUploadReference,
  onPickReferenceFromCanvas,
  onUseSelectedCanvasReferences,
  skillPickerSlot,
  isWorking,
  isSubmitting,
  canSend,
  onSend,
  onInterrupt,
}: ComposerControlRowProps) {
  const projectId = useAIStore((s) => s.projectId);
  const activeMoodboardId = useMoodboardStore((s) =>
    projectId ? (s.activeByProject[projectId] ?? null) : null,
  );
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
  const moodboardAnchorRef = useRef<HTMLDivElement>(null);
  const promptLibraryAnchorRef = useRef<HTMLDivElement>(null);

  return (
    <div className="flex items-center justify-between gap-2 px-3 pb-3 pt-1">
      <div className="flex min-w-0 items-center gap-1">
        <ChatModeSwitch disabled={isWorking || isSubmitting} />
        <div className="relative flex items-center">
          <DropdownMenu modal={false}>
            <DropdownMenuTrigger asChild>
              <button
                type="button"
                disabled={isSubmitting}
                className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-muted/70 text-muted-foreground transition-colors hover:bg-accent hover:text-foreground focus-visible:outline-hidden focus-visible:ring-1 focus-visible:ring-ring disabled:opacity-40"
                aria-label={t("shortcutsMenus.plusMenuLabel")}
                title={t("shortcutsMenus.plusMenuLabel")}
              >
                <PlusIcon className="h-4 w-4" />
              </button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="start" side="top" sideOffset={8} className="z-320 w-56">
              <DropdownMenuItem disabled={referenceDisabled} onSelect={onUploadReference}>
                <UploadSimpleIcon className="h-4 w-4" />
                {t("chat.uploadReference")}
              </DropdownMenuItem>
              <DropdownMenuItem disabled={referenceDisabled} onSelect={onPickReferenceFromCanvas}>
                <CursorClickIcon className="h-4 w-4" />
                {t("chat.pickCanvasReference")}
              </DropdownMenuItem>
              <DropdownMenuItem
                disabled={referenceDisabled || !canUseSelectedCanvasImages}
                onSelect={onUseSelectedCanvasReferences}
              >
                <ImagesIcon className="h-4 w-4" />
                {t("chat.useSelectedCanvasReferences")}
              </DropdownMenuItem>
              <DropdownMenuSeparator />
              <DropdownMenuItem
                disabled={skillsDisabled}
                onSelect={() => {
                  requestAnimationFrame(onOpenSkills);
                }}
              >
                <PuzzlePieceIcon className="h-4 w-4" />
                {t("shortcutsMenus.skillsMenuItem")}
              </DropdownMenuItem>
              <DropdownMenuItem
                disabled={!projectId}
                onSelect={() => {
                  requestAnimationFrame(() => {
                    moodboardAnchorRef.current?.querySelector("button")?.click();
                  });
                }}
              >
                <GridFourIcon className="h-4 w-4" weight={activeMoodboardId ? "fill" : "regular"} />
                <span className="flex-1">{t("shortcutsMenus.moodboardMenuItem")}</span>
                {activeMoodboardId ? (
                  <span aria-hidden="true" className="h-1.5 w-1.5 rounded-full bg-foreground" />
                ) : null}
              </DropdownMenuItem>
              <DropdownMenuItem
                onSelect={() => {
                  requestAnimationFrame(() => {
                    promptLibraryAnchorRef.current?.querySelector("button")?.click();
                  });
                }}
              >
                <TextAaIcon className="h-4 w-4" />
                {t("shortcutsMenus.promptLibraryMenuItem")}
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
          {skillPickerSlot}
          <div
            ref={moodboardAnchorRef}
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 overflow-hidden opacity-0 [&>button]:h-full [&>button]:w-full"
          >
            <MoodboardPicker projectId={projectId} variant="composer" />
          </div>
          <div
            ref={promptLibraryAnchorRef}
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 overflow-hidden opacity-0 [&>button]:h-full [&>button]:w-full"
          >
            <PromptLibraryPopover currentPrompt={currentPrompt} onInsertPrompt={onInsertPrompt} />
          </div>
        </div>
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
