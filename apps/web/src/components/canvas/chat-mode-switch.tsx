import { CaretDownIcon, CheckIcon, FilmStripIcon, ImageIcon } from "@phosphor-icons/react";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { AgentIcon } from "@/components/canvas/agent-icon";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { type ChatComposerMode, useAgentStore } from "@/stores/use-agent-store";
import { useAIStore } from "@/stores/use-ai-store";

interface ChatModeSwitchProps {
  disabled?: boolean;
}

const MODE_OPTIONS: Array<{ value: ChatComposerMode }> = [
  { value: "agent" },
  { value: "generate-image" },
  { value: "generate-video" },
];

export function ChatModeSwitch({ disabled = false }: ChatModeSwitchProps) {
  const [open, setOpen] = useState(false);
  const chatComposerMode = useAgentStore((s) => s.chatComposerMode);
  const setChatComposerMode = useAgentStore((s) => s.setChatComposerMode);
  const projectId = useAIStore((s) => s.projectId);
  const { t } = useTranslation("canvas");

  const handleChange = (value: ChatComposerMode) => {
    setChatComposerMode(value, projectId);
    setOpen(false);
  };

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <button
          type="button"
          disabled={disabled}
          className="flex h-8 max-w-[132px] items-center gap-1.5 rounded-full bg-muted/70 px-2.5 text-xs font-medium text-foreground transition-colors hover:bg-accent focus-visible:outline-hidden focus-visible:ring-1 focus-visible:ring-ring disabled:opacity-40"
          aria-label={t("chat.composerMode.label")}
        >
          {chatComposerMode === "agent" ? (
            <AgentIcon className="h-3.5 w-3.5 shrink-0" />
          ) : chatComposerMode === "generate-image" ? (
            <ImageIcon className="h-3.5 w-3.5 shrink-0" />
          ) : (
            <FilmStripIcon className="h-3.5 w-3.5 shrink-0" />
          )}
          <span className="truncate">
            {chatComposerMode === "agent"
              ? t("chat.composerMode.agent")
              : chatComposerMode === "generate-image"
                ? t("chat.composerMode.generateImage")
                : t("chat.composerMode.generateVideo")}
          </span>
          <CaretDownIcon className="h-3 w-3 shrink-0 text-muted-foreground" />
        </button>
      </PopoverTrigger>
      <PopoverContent
        align="start"
        side="top"
        sideOffset={8}
        collisionPadding={16}
        style={{ zIndex: 300 }}
        className="w-56 overflow-hidden rounded-[14px] border-border/80 bg-popover/95 p-1 shadow-[0_16px_40px_rgba(0,0,0,0.35)] backdrop-blur-xl"
      >
        {MODE_OPTIONS.map((option) => {
          const isActive = chatComposerMode === option.value;
          return (
            <button
              key={option.value}
              type="button"
              disabled={disabled}
              onClick={() => handleChange(option.value)}
              className="flex w-full items-center gap-2.5 rounded-[10px] px-2.5 py-2 text-left transition-colors hover:bg-accent disabled:opacity-40"
            >
              {option.value === "agent" ? (
                <AgentIcon className="h-5 w-5 shrink-0" />
              ) : option.value === "generate-image" ? (
                <ImageIcon className="h-4 w-4 shrink-0" weight="fill" />
              ) : (
                <FilmStripIcon className="h-4 w-4 shrink-0" weight="fill" />
              )}
              <span className="flex min-w-0 flex-1 flex-col leading-tight">
                <span className="text-[13px] font-medium text-foreground">
                  {option.value === "agent"
                    ? t("chat.composerMode.agent")
                    : option.value === "generate-image"
                      ? t("chat.composerMode.generateImage")
                      : t("chat.composerMode.generateVideo")}
                </span>
                <span className="text-[11px] text-muted-foreground">
                  {option.value === "agent"
                    ? t("chat.composerMode.agentLabel")
                    : option.value === "generate-image"
                      ? t("chat.composerMode.generateImageLabel")
                      : t("chat.composerMode.generateVideoLabel")}
                </span>
              </span>
              {isActive ? (
                <CheckIcon className="h-4 w-4 shrink-0 text-foreground" weight="bold" />
              ) : null}
            </button>
          );
        })}
      </PopoverContent>
    </Popover>
  );
}
