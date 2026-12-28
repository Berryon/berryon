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
  TextAaIcon,
  UploadSimpleIcon,
} from "@phosphor-icons/react";
import { type ReactNode, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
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
import { AgentComposerControls, AgentSendButton } from "./agent-composer-shell";
import { ChatModeSwitch } from "./chat-mode-switch";
import { ChatModelPreferences } from "./chat-model-preferences";
import { DirectGenerationSettings } from "./direct-generation-settings";
import type { ModelOptionListProps } from "./model-select";
import { PromptLibraryPopover } from "./prompt-library-popover";

type LibraryPicker = "moodboard" | "promptLibrary";

interface ComposerControlRowProps {
  currentPrompt: string;
  hasReferenceImages: boolean;
  referenceCount?: number;
  referenceDisabled: boolean;
  skillsDisabled?: boolean;
  canUseSelectedCanvasImages: boolean;
  onInsertMentionTrigger: () => void;
  onInsertPrompt: (prompt: string) => void;
  onOpenSkills?: (trigger: HTMLButtonElement | null) => void;
  onUploadReference: () => void;
  onPickReferenceFromCanvas: () => void;
  onUseSelectedCanvasReferences: () => void;
  skillPickerSlot?: ReactNode;
  isWorking: boolean;
  isSubmitting: boolean;
  quoteMicroUsd?: ModelOptionListProps["quoteMicroUsd"];
  approvedMicroUsd?: number;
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
  quoteMicroUsd,
  approvedMicroUsd,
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
  const plusRef = useRef<HTMLButtonElement>(null);
  const [activePicker, setActivePicker] = useState<LibraryPicker | null>(null);

  function pickerControl(picker: LibraryPicker) {
    return {
      anchorRef: plusRef,
      open: activePicker === picker,
      onOpenChange: (open: boolean) => setActivePicker(open ? picker : null),
    };
  }

  return (
    <AgentComposerControls
      start={
        <>
          <ChatModeSwitch disabled={isWorking || isSubmitting} />
          <div className="relative flex items-center">
            <DropdownMenu modal={false} handoffScope={projectId}>
              <DropdownMenuTrigger asChild>
                <button
                  ref={plusRef}
                  type="button"
                  disabled={isSubmitting}
                  className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-muted/70 text-muted-foreground transition-colors hover:bg-accent hover:text-foreground focus-visible:outline-hidden focus-visible:ring-1 focus-visible:ring-ring disabled:opacity-40"
                  aria-label={t("shortcutsMenus.plusMenuLabel")}
                  title={t("shortcutsMenus.plusMenuLabel")}
                >
                  <PlusIcon className="h-4 w-4" />
                </button>
              </DropdownMenuTrigger>
              <DropdownMenuContent
                align="start"
                side="top"
                sideOffset={8}
                style={{ zIndex: 320 }}
                className="w-56"
              >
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
                  onSelectAfterClose={() => onOpenSkills(plusRef.current)}
                >
                  <PuzzlePieceIcon className="h-4 w-4" />
                  {t("shortcutsMenus.skillsMenuItem")}
                </DropdownMenuItem>
                <DropdownMenuItem
                  disabled={!projectId}
                  onSelectAfterClose={() => setActivePicker("moodboard")}
                >
                  <GridFourIcon
                    className="h-4 w-4"
                    weight={activeMoodboardId ? "fill" : "regular"}
                  />
                  <span className="flex-1">{t("shortcutsMenus.moodboardMenuItem")}</span>
                  {activeMoodboardId ? (
                    <span aria-hidden="true" className="h-1.5 w-1.5 rounded-full bg-foreground" />
                  ) : null}
                </DropdownMenuItem>
                <DropdownMenuItem onSelectAfterClose={() => setActivePicker("promptLibrary")}>
                  <TextAaIcon className="h-4 w-4" />
                  {t("shortcutsMenus.promptLibraryMenuItem")}
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
            {skillPickerSlot}
            <MoodboardPicker projectId={projectId} menuControl={pickerControl("moodboard")} />
            <PromptLibraryPopover
              menuControl={pickerControl("promptLibrary")}
              currentPrompt={currentPrompt}
              onInsertPrompt={onInsertPrompt}
            />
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
        </>
      }
      end={
        <>
          {isDirectMode && !isWorking ? (
            <DirectGenerationSettings
              quoteMicroUsd={quoteMicroUsd}
              approvedMicroUsd={approvedMicroUsd}
              mediaMode={chatComposerMode === "generate-video" ? "video" : "image"}
              hasReferenceImages={hasReferenceImages}
              referenceCount={referenceCount}
            />
          ) : null}
          {isAgentMode ? <ChatModelPreferences /> : null}
          <AgentSendButton
            working={isWorking}
            submitting={isSubmitting}
            disabled={!canSend}
            icon={
              <SendIcon
                className="relative z-1 h-5 w-5"
                weight={isAgentMode ? "regular" : "bold"}
              />
            }
            onSend={onSend}
            onStop={onInterrupt}
          />
        </>
      }
    />
  );
}
