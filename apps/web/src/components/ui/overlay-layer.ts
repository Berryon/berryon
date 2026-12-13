import { type CSSProperties, createContext, useContext } from "react";

// Portals escape overflow and transforms, but should stay above their owning
// overlay. Share the layer through React, without moving poppers inside a
// scrollable dialog or forcing unrelated page controls above every modal.
export const OverlayLayer = createContext<number | undefined>(undefined);

export function useOverlayLayer(style?: CSSProperties, modal = false) {
  const parent = useContext(OverlayLayer);
  const requested = typeof style?.zIndex === "number" ? style.zIndex : undefined;
  // Reserve the level immediately below a nested modal for its backdrop.
  const layer =
    parent === undefined ? requested : Math.max(requested ?? 0, parent + (modal ? 2 : 1));
  return {
    layer,
    style: layer === undefined ? style : { ...style, zIndex: layer },
    backdrop: modal && layer !== undefined ? { zIndex: layer - 1 } : undefined,
  };
}
