export type LayerAgentModel = "gpt-5.6-luna" | "gpt-5.6-terra" | "gpt-5.6-sol";
export type LayerAgentStrategy = "separate-calls" | "sprite-sheet";
export type LayerAgentQuality = "low" | "medium" | "high";

export type LayerAgentConfig = {
  configured: boolean;
  models: readonly LayerAgentModel[];
  defaultPrompts: Record<LayerAgentStrategy, string>;
};

export type LayerAgentResult = {
  responseId: string | null;
  status: string | null;
  model: LayerAgentModel;
  strategy: LayerAgentStrategy;
  durationMs: number;
  images: Array<{
    id: string;
    dataUrl: string;
    revisedPrompt: string | null;
    status: string | null;
    base64Chars: number;
  }>;
  messages: string[];
  outputItems: Array<{
    type: string;
    status: string | null;
    hasImageResult: boolean;
  }>;
  usage: unknown;
};
