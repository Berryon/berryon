export type AnnotationKind = "point" | "area" | "stroke";

export interface NormalizedPoint {
  x: number;
  y: number;
}

export interface NormalizedRect extends NormalizedPoint {
  w: number;
  h: number;
}

interface AnnotationBase {
  id: string;
  label: string;
  color: string;
  colorName: string;
}

export interface PointAnnotation extends AnnotationBase {
  kind: "point";
  point: NormalizedPoint;
}

export interface AreaAnnotation extends AnnotationBase {
  kind: "area";
  rect: NormalizedRect;
}

export interface StrokeAnnotation extends AnnotationBase {
  kind: "stroke";
  paths: NormalizedPoint[][];
}

export type ImageAnnotation = PointAnnotation | AreaAnnotation | StrokeAnnotation;

export type ResizeCorner = "top-left" | "top-right" | "bottom-right" | "bottom-left";

export interface AnnotationDrag {
  annotation: ImageAnnotation;
  startX: number;
  startY: number;
  mode: "move" | ResizeCorner;
}

export interface AnnotationPromptNode {
  type?: string;
  text?: string;
  attrs?: Record<string, unknown>;
  content?: AnnotationPromptNode[];
}
