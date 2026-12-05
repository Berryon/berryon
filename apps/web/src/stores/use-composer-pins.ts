import type { RecognizePointCandidate, TouchEditArea } from "@repo/shared";
import { create } from "zustand";

export type TouchEditToolMode = "pin" | "box" | "lasso";

/** Inline Agent composer pin. The composer document is the source of truth. */
export interface ComposerPinAttrs {
  pinId: string;
  number: number;
  imageUrl: string;
  shapeId: string;
  imageLabel: string;
  x: number;
  y: number;
  area?: TouchEditArea;
  objectLabel?: string;
  note: string;
}

export type NewComposerPin = Omit<ComposerPinAttrs, "number">;

export type ComposerPinPatch = Partial<
  Pick<ComposerPinAttrs, "note" | "x" | "y" | "area" | "objectLabel">
>;

export interface ComposerPinCommands {
  insert: (pin: NewComposerPin) => void;
  update: (pinId: string, patch: ComposerPinPatch) => void;
  remove: (pinId: string) => void;
  submit?: () => void;
}

interface ComposerPinState {
  /** Mirror of the pins currently in the composer, in message order. */
  pins: ComposerPinAttrs[];
  /** Focused image shape when pin mode was entered from a toolbar, or "*" for canvas-wide mode. */
  pinModeShapeId: string | null;
  /** Active Touch Edit marking tool while pin mode is active. */
  toolMode: TouchEditToolMode;
  /** Pin whose instruction editor is open on the canvas. */
  editingPinId: string | null;
  /** Pin currently hovered on the canvas or in the chat composer. */
  hoveredPinId: string | null;
  /** Ephemeral lasso polygons keyed by pinId (display-only canvas guide). */
  lassoByPinId: Record<string, number[]>;
  /** Vision object recognition loading flags keyed by pinId. */
  detectingByPinId: Record<string, boolean>;
  /** Vision object recognition candidates keyed by pinId. */
  candidatesByPinId: Record<string, RecognizePointCandidate[]>;
  commands: ComposerPinCommands | null;
  setPins: (pins: ComposerPinAttrs[]) => void;
  setPinMode: (shapeId: string | null, toolMode?: TouchEditToolMode) => void;
  setToolMode: (toolMode: TouchEditToolMode) => void;
  setEditingPin: (pinId: string | null) => void;
  setHoveredPin: (pinId: string | null) => void;
  setLassoPoints: (pinId: string, points: number[] | null) => void;
  setPinDetecting: (pinId: string, detecting: boolean) => void;
  setPinCandidates: (pinId: string, candidates: RecognizePointCandidate[]) => void;
  registerCommands: (commands: ComposerPinCommands | null) => void;
}

function samePins(left: ComposerPinAttrs[], right: ComposerPinAttrs[]) {
  return (
    left.length === right.length &&
    left.every((pin, index) => JSON.stringify(pin) === JSON.stringify(right[index]))
  );
}

export const useComposerPins = create<ComposerPinState>()((set, get) => ({
  pins: [],
  pinModeShapeId: null,
  toolMode: "pin",
  editingPinId: null,
  hoveredPinId: null,
  lassoByPinId: {},
  detectingByPinId: {},
  candidatesByPinId: {},
  commands: null,
  setPins: (pins) => {
    if (samePins(get().pins, pins)) return;
    const validIds = new Set(pins.map((pin) => pin.pinId));
    const editing = get().editingPinId;
    const hovered = get().hoveredPinId;
    const prune = <T>(record: Record<string, T>) => {
      const next: Record<string, T> = {};
      for (const [key, value] of Object.entries(record)) {
        if (validIds.has(key)) next[key] = value;
      }
      return next;
    };
    set({
      pins,
      editingPinId: editing && validIds.has(editing) ? editing : null,
      hoveredPinId: hovered && validIds.has(hovered) ? hovered : null,
      lassoByPinId: prune(get().lassoByPinId),
      detectingByPinId: prune(get().detectingByPinId),
      candidatesByPinId: prune(get().candidatesByPinId),
    });
  },
  setPinMode: (pinModeShapeId, toolMode) =>
    set((state) => ({
      pinModeShapeId,
      toolMode: toolMode ?? (pinModeShapeId ? state.toolMode : "pin"),
      editingPinId: null,
    })),
  setToolMode: (toolMode) => set({ toolMode }),
  setEditingPin: (editingPinId) => set({ editingPinId }),
  setHoveredPin: (hoveredPinId) => set({ hoveredPinId }),
  setLassoPoints: (pinId, points) =>
    set((state) => {
      const next = { ...state.lassoByPinId };
      if (points && points.length >= 6) next[pinId] = points;
      else delete next[pinId];
      return { lassoByPinId: next };
    }),
  setPinDetecting: (pinId, detecting) =>
    set((state) => {
      const next = { ...state.detectingByPinId };
      if (detecting) next[pinId] = true;
      else delete next[pinId];
      return { detectingByPinId: next };
    }),
  setPinCandidates: (pinId, candidates) =>
    set((state) => ({
      candidatesByPinId: { ...state.candidatesByPinId, [pinId]: candidates },
    })),
  registerCommands: (commands) => set({ commands }),
}));

export function createComposerPinId() {
  return `pin-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
}
