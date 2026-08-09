import type { ChatComposerMode } from "@/stores/use-agent-store";

type ChatModeContentKey = "agent" | "image" | "video";

interface ChatModeContent {
  contentKey: ChatModeContentKey;
  starterPromptKeys: readonly string[];
}

export const CHAT_MODE_CONTENT = {
  agent: {
    contentKey: "agent",
    starterPromptKeys: ["campaign", "directions", "plan"],
  },
  "generate-image": {
    contentKey: "image",
    starterPromptKeys: ["productVisual", "socialPoster", "referenceRestyle"],
  },
  "generate-video": {
    contentKey: "video",
    starterPromptKeys: ["productCamera", "animateReference", "cinematicScene"],
  },
} satisfies Record<ChatComposerMode, ChatModeContent>;

export function getChatModePlaceholderKey(mode: ChatComposerMode, hasSelection: boolean) {
  const { contentKey } = CHAT_MODE_CONTENT[mode];
  const stateKey = hasSelection ? "placeholderWithSelection" : "placeholderDefault";
  return `chat.modeContent.${contentKey}.${stateKey}`;
}
