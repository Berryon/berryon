import type { MockupDecalLayer } from "@repo/shared";
import type { TLBaseShape } from "tldraw";

export const MOCKUP_SHAPE_TYPE = "mockup" as const;

export type MockupSurfaceMode = "loading" | "ai-depth" | "client-fallback";

export type TLMockupShape = TLBaseShape<
  typeof MOCKUP_SHAPE_TYPE,
  {
    w: number;
    h: number;
    baseUrl: string;
    name: string;
    sourceAssetId: string;
    naturalW: number;
    naturalH: number;
    decalsJson: string;
    surfaceMode: MockupSurfaceMode;
  }
>;

export function parseMockupDecals(decalsJson: string): MockupDecalLayer[] {
  if (!decalsJson) return [];
  try {
    const parsed = JSON.parse(decalsJson);
    if (!Array.isArray(parsed)) return [];
    return parsed as MockupDecalLayer[];
  } catch {
    return [];
  }
}

export function serializeMockupDecals(decals: readonly MockupDecalLayer[]): string {
  return JSON.stringify(decals);
}

export function createMockupDecal(input: {
  src: string;
  name?: string;
  x?: number;
  y?: number;
  w?: number;
  h?: number;
}): MockupDecalLayer {
  return {
    id: `decal-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
    src: input.src,
    ...(input.name !== undefined ? { name: input.name } : {}),
    x: input.x ?? 0.5,
    y: input.y ?? 0.5,
    w: input.w ?? 0.36,
    h: input.h ?? 0.36,
    rotation: 0,
    opacity: 0.94,
    warpStrength: 0.72,
    lightingStrength: 0.85,
    clipToSubject: true,
    blendMode: "realistic",
  };
}
