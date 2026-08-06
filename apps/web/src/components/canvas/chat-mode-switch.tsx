import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { type ChatComposerMode, useAgentStore } from "@/stores/use-agent-store";
import { useAIStore } from "@/stores/use-ai-store";
import { useTranslation } from "react-i18next";

interface ChatModeSwitchProps {
  disabled?: boolean;
}

export function ChatModeSwitch({ disabled = false }: ChatModeSwitchProps) {
  const chatComposerMode = useAgentStore((s) => s.chatComposerMode);
  const setChatComposerMode = useAgentStore((s) => s.setChatComposerMode);
  const projectId = useAIStore((s) => s.projectId);
  const { t } = useTranslation("canvas");

  const handleChange = (value: string) => {
    setChatComposerMode(value as ChatComposerMode, projectId);
  };

  return (
    <Tabs value={chatComposerMode} onValueChange={handleChange}>
      <TabsList className="h-8 gap-0.5 rounded-[10px] p-0.5">
        <TabsTrigger
          value="agent"
          disabled={disabled}
          className="h-7 rounded-[8px] px-2.5 text-xs data-[state=active]:bg-background data-[state=active]:shadow-sm"
          title={t("chat.composerMode.agentLabel")}
        >
          {t("chat.composerMode.agent")}
        </TabsTrigger>
        <TabsTrigger
          value="generation"
          disabled={disabled}
          className="h-7 rounded-[8px] px-2.5 text-xs data-[state=active]:bg-background data-[state=active]:shadow-sm"
          title={t("chat.composerMode.generationLabel")}
        >
          {t("chat.composerMode.generation")}
        </TabsTrigger>
      </TabsList>
    </Tabs>
  );
}
