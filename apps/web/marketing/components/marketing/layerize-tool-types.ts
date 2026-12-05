import type { EditableLayer } from "@repo/shared";
import type { DownloadableLayer } from "../../lib/layerize-download";

export type LayerizeToolStatus = "idle" | "submitting" | "polling" | "succeeded" | "failed";

export type LayerizeResultLayer = DownloadableLayer & {
  bbox?: { x: number; y: number; w: number; h: number };
  canvasSize?: { width: number; height: number };
  editable?: EditableLayer;
  height?: number;
  hidden: boolean;
  imageFit?: {
    fit: "cover" | "contain";
    positionX: "left" | "center" | "right";
    positionY: "top" | "center" | "bottom";
  };
  imageStyle?: Extract<EditableLayer, { kind: "vector" }>;
  layoutBounds?: { x: number; y: number; width: number; height: number };
  mediaId: string;
  pairId?: string;
  textMode?: "svg" | "font";
  width?: number;
  zOrder: number;
};
