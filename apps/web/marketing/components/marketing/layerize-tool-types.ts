import type { DownloadableLayer } from "../../lib/layerize-download";

export type LayerizeToolStatus = "idle" | "submitting" | "polling" | "succeeded" | "failed";

export type LayerizeResultLayer = DownloadableLayer & {
  bbox?: { x: number; y: number; w: number; h: number };
  height?: number;
  width?: number;
};
