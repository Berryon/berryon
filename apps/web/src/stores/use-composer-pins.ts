import { create } from "zustand";

/** Inline Agent composer pin. The composer document is the source of truth. */
export interface ComposerPinAttrs {
  pinId: string;
  number: number;
  imageUrl: string;
  shapeId: string;
  imageLabel: string;
  x: number;
  y: number;
  note: string;
}

export type NewComposerPin = Omit<ComposerPinAttrs, "number">;

export interface ComposerPinCommands {
  insert: (pin: NewComposerPin) => void;
  update: (pinId: string, patch: Partial<Pick<ComposerPinAttrs, "note" | "x" | "y">>) => void;
  remove: (pinId: string) => void;
}

interface ComposerPinState {
  /** Mirror of the pins currently in the composer, in message order. */
  pins: ComposerPinAttrs[];
  /** Image shape that accepts new pins, or null when pin mode is off. */
  pinModeShapeId: string | null;
  /** Pin whose instruction editor is open on the canvas. */
  editingPinId: string | null;
  commands: ComposerPinCommands | null;
  setPins: (pins: ComposerPinAttrs[]) => void;
  setPinMode: (shapeId: string | null) => void;
  setEditingPin: (pinId: string | null) => void;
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
  editingPinId: null,
  commands: null,
  setPins: (pins) => {
    if (samePins(get().pins, pins)) return;
    const editing = get().editingPinId;
    set({
      pins,
      editingPinId: editing && pins.some((pin) => pin.pinId === editing) ? editing : null,
    });
  },
  setPinMode: (pinModeShapeId) => set({ pinModeShapeId, editingPinId: null }),
  setEditingPin: (editingPinId) => set({ editingPinId }),
  registerCommands: (commands) => set({ commands }),
}));

export function createComposerPinId() {
  return `pin-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
}
