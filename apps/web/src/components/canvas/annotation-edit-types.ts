export type AnnotationKind = "point" | "area";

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

export type ImageAnnotation = PointAnnotation | AreaAnnotation;

export interface AnnotationPromptNode {
  type?: string;
  text?: string;
  attrs?: Record<string, unknown>;
  content?: AnnotationPromptNode[];
}
