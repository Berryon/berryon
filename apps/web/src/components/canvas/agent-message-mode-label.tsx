import type { ChatMessage } from "@/stores/use-agent-store";
import { ImageIcon, SparkleIcon, VideoCameraIcon } from "@phosphor-icons/react";
import { useTranslation } from "react-i18next";

const LABEL_KEYS = {
  agent: "chat.composerMode.agent",
  image: "chat.composerMode.generateImage",
  video: "chat.composerMode.generateVideo",
} as const;

export function AgentMessageModeLabel({ mode }: { mode: ChatMessage["mode"] }) {
  const { t } = useTranslation("canvas");
  let icon = <SparkleIcon className="h-3 w-3" />;
  if (mode === "image") icon = <ImageIcon className="h-3 w-3" />;
  if (mode === "video") icon = <VideoCameraIcon className="h-3 w-3" />;

  return (
    <span
      data-chat-message-mode={mode}
      className="inline-flex items-center gap-1 px-1 text-[10px] leading-none text-muted-foreground"
    >
      {icon}
      <span>{t(LABEL_KEYS[mode])}</span>
    </span>
  );
}
