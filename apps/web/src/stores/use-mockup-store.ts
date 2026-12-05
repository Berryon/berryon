import type { MockupDecalLayer } from "@repo/shared";
import { create } from "zustand";

export interface MockupDragPreview {
  mockupShapeId: string;
  sourceShapeId: string;
  decal: MockupDecalLayer;
}

interface MockupUIState {
  /** Currently selected decal id inside the active mockup shape. */
  selectedDecalId: string | null;
  /** Image shape ids currently showing the sweep-blur "Preparing Mockup" animation. */
  preparingShapeIds: Record<string, boolean>;
  /** Live warped preview while dragging a canvas image over a mockup shape. */
  dragPreview: MockupDragPreview | null;
  /** Live rendered canvas elements keyed by mockup shapeId for fast export/rasterize. */
  canvasRefs: Record<string, HTMLCanvasElement | null>;
  setSelectedDecalId: (id: string | null) => void;
  setPreparingShape: (shapeId: string, preparing: boolean) => void;
  setDragPreview: (preview: MockupDragPreview | null) => void;
  registerCanvas: (shapeId: string, canvas: HTMLCanvasElement | null) => void;
}

export const useMockupStore = create<MockupUIState>()((set) => ({
  selectedDecalId: null,
  preparingShapeIds: {},
  dragPreview: null,
  canvasRefs: {},
  setSelectedDecalId: (selectedDecalId) => set({ selectedDecalId }),
  setPreparingShape: (shapeId, preparing) =>
    set((state) => {
      const next = { ...state.preparingShapeIds };
      if (preparing) next[shapeId] = true;
      else delete next[shapeId];
      return { preparingShapeIds: next };
    }),
  setDragPreview: (dragPreview) => set({ dragPreview }),
  registerCanvas: (shapeId, canvas) =>
    set((state) => {
      const next = { ...state.canvasRefs };
      if (canvas) next[shapeId] = canvas;
      else delete next[shapeId];
      return { canvasRefs: next };
    }),
}));
