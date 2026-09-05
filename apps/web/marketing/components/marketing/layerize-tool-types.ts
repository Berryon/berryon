import type { DownloadableLayer } from "../../lib/layerize-download";

export type LayerizeToolStatus = "idle" | "submitting" | "polling" | "succeeded" | "failed";

export type LayerizeResultLayer = DownloadableLayer & {
  height?: number;
  width?: number;
};
