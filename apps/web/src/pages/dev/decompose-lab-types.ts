export type StrategyId = "qwen-layered";
export type RunStatus = "succeeded" | "failed";
export type LayerType = "background" | "subject";
export type LabNumLayers = 2 | 3 | 4 | 5 | 6 | 7 | 8;

export type LabLayer = {
  id: string;
  type: LayerType;
  index: number;
  bbox: { x: number; y: number; w: number; h: number };
  imageDataUrl: string;
  mimeType: string;
  width: number;
  height: number;
  areaPercent: number;
};

export type LabArtifact = {
  id: string;
  label: string;
  imageDataUrl: string;
  mimeType: string;
  width: number;
  height: number;
};

export type LabRunResult = {
  strategy: StrategyId;
  label: string;
  status: RunStatus;
  durationMs: number;
  layers: LabLayer[];
  artifacts: LabArtifact[];
  summary: string;
  providerRequestId?: string;
  error?: string;
  warnings?: string[];
};

export type LabResponse = {
  imageUrl: string;
  numLayers: LabNumLayers;
  startedAt: string;
  totalDurationMs: number;
  results: LabRunResult[];
};

export type LabSample = {
  id: string;
  title: string;
  description: string;
  expectedElements: string[];
  imageUrl: string;
  width: number;
  height: number;
  sourcePageUrl: string;
  sourceLabel: string;
  licenseLabel: string;
};

export type LabResultEntry = {
  id: string;
  title: string;
  imageUrl: string;
  response: LabResponse;
};

export const LAYER_OPTIONS: LabNumLayers[] = [2, 3, 4, 5, 6, 7, 8];
