import { useEffect, useState } from "react";
import { NODE_FLOW_DOCK_MIN_WIDTH } from "./chrome-insets";

const FILM_WIDE_MIN_WIDTH = 1100;
const FILM_EDITOR_MIN_WIDTH = 620;

export function isFilmCompact(viewportWidth: number, agentWidth: number) {
  const docked = viewportWidth >= NODE_FLOW_DOCK_MIN_WIDTH ? agentWidth : 0;
  return viewportWidth < FILM_WIDE_MIN_WIDTH || viewportWidth - docked < FILM_EDITOR_MIN_WIDTH;
}

export function useFilmCompact(agentWidth: number) {
  const [viewportWidth, setViewportWidth] = useState(() => window.innerWidth);
  useEffect(() => {
    const resize = () => setViewportWidth(window.innerWidth);
    window.addEventListener("resize", resize);
    return () => window.removeEventListener("resize", resize);
  }, []);
  return isFilmCompact(viewportWidth, agentWidth);
}
