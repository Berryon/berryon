import type {
  EditVideo,
  ImageBackground,
  ImageQuality,
  ImageSize,
  KlingLongImageOptions,
  LayerMetadata,
  MidjourneyOptions,
  VideoResolution,
} from "@repo/shared";

export interface GenerateImageParams {
  prompt: string;
  negativePrompt?: string;
  model?: string;
  aspectRatio?: string;
  imageSize?: ImageSize;
  numberOfImages?: number;
  referenceImages?: string[];
  quality?: ImageQuality;
  width?: number;
  height?: number;
  outputFormat?: "png" | "gif";
  background?: ImageBackground;
  frameCount?: number;
  frameDurationMs?: number;
  midjourneyOptions?: MidjourneyOptions;
  longImage?: KlingLongImageOptions;
  onProviderRequestId?: (requestId: string) => void;
}

export interface GenerateImageResult {
  imageData: Buffer;
  width: number;
  height: number;
  mimeType: string;
  durationMs: number;
  layerMetadata?: LayerMetadata;
}

export interface GenerateMultipleImagesResult {
  images: GenerateImageResult[];
  totalDurationMs: number;
  providerRequestId?: string;
}

/** Provider-ready URLs: maskData is the staged GPT alpha mask, not the browser brush mask. */
export interface InpaintImageParams {
  prompt: string;
  imageData: string;
  maskData: string;
  onProviderRequestId?: (requestId: string) => void;
}

export interface ExpandImageParams {
  prompt?: string;
  imageData: string;
  sourceWidth: number;
  sourceHeight: number;
  targetWidth: number;
  targetHeight: number;
  offsetX: number;
  offsetY: number;
  providerModel?: string;
  onProviderRequestId?: (requestId: string) => void;
}

export interface RemoveBackgroundParams {
  imageData: string;
  onProviderRequestId?: (requestId: string) => void;
}

export interface RemoveBackgroundResult {
  imageData: Buffer;
  mimeType: "image/png";
  width: number;
  height: number;
  durationMs: number;
  providerRequestId?: string;
}

export interface GenerateVideoParams {
  prompt: string;
  model?: string;
  aspectRatio?: string;
  duration?: number;
  referenceImages?: string[];
  referenceVideos?: string[];
  referenceAudios?: string[];
  referenceVideoSeconds?: number[];
  referenceAudioSeconds?: number[];
  /** Server-issued private-avatar `asset://` refs. Never populated from public bodies. */
  referenceAssets?: string[];
  referenceImage?: string;
  videoInputMode?: "first-frame" | "start-end" | "reference";
  generateAudio?: boolean;
  startImage?: string;
  endImage?: string;
  resolution?: VideoResolution;
  /** VI05 provider audio switch; omitted keeps the provider default (audio on). */
  audio?: boolean;
  onProviderRequestId?: (requestId: string) => void;
}

export interface GenerateVideoResult {
  videoData: Buffer;
  mimeType: string;
  durationMs: number;
  providerRequestId?: string;
}

export type EditVideoParams = EditVideo & {
  onProviderRequestId?: (requestId: string) => void;
};

export interface UpscaleImageParams {
  imageData: string;
  upscaleFactor: "x2" | "x4";
  onProviderRequestId?: (requestId: string) => void;
}

export interface UpscaleImageResult {
  imageData: Buffer;
  mimeType: string;
  durationMs: number;
  providerRequestId?: string;
}
