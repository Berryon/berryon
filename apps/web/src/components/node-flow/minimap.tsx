import { MiniMap, useReactFlow, useStore, type Viewport } from "@xyflow/react";
import { motion, useMotionValue, useReducedMotion, useSpring } from "framer-motion";
import { type PointerEvent, useCallback, useEffect, useLayoutEffect, useMemo, useRef } from "react";
import { useTranslation } from "react-i18next";
import {
  getNodeFlowMiniMapClickViewport,
  getNodeFlowMiniMapDragViewport,
  getNodeFlowMiniMapGeometry,
  isNodeFlowMiniMapFramePoint,
} from "./minimap-geometry";
import { nodeFlowWheelGuard } from "./wheel-guard";
import "./minimap.css";

type DragStart = {
  pointer: { x: number; y: number };
  viewport: Viewport;
  frame: { x: number; y: number };
};

export function NodeFlowMiniMap() {
  const { t } = useTranslation("nodeFlow");
  const graph = useReactFlow();
  const nodes = useStore((state) => state.nodes);
  const transform = useStore((state) => state.transform);
  const width = useStore((state) => state.width);
  const height = useStore((state) => state.height);
  const reducedMotion = useReducedMotion();
  const springX = useSpring(0, { stiffness: 120, damping: 18, mass: 1 });
  const springY = useSpring(0, { stiffness: 120, damping: 18, mass: 1 });
  const frameX = useMotionValue(0);
  const frameY = useMotionValue(0);
  const frameWidth = useMotionValue(0);
  const frameHeight = useMotionValue(0);
  const syncActive = useRef(false);
  const selfUpdate = useRef(false);
  const drag = useRef<DragStart | null>(null);
  const syncTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const graphRef = useRef(graph);
  graphRef.current = graph;
  const geometry = useMemo(
    () =>
      getNodeFlowMiniMapGeometry(
        nodes,
        { x: transform[0], y: transform[1], zoom: transform[2] },
        { width, height },
      ),
    [nodes, transform, width, height],
  );
  const mapping = useRef(geometry);

  useLayoutEffect(() => {
    mapping.current = geometry;
    if (drag.current) return;
    frameX.set(geometry.frame.x);
    frameY.set(geometry.frame.y);
    frameWidth.set(geometry.frame.width);
    frameHeight.set(geometry.frame.height);
    if (selfUpdate.current) {
      selfUpdate.current = false;
      return;
    }
    springX.jump(transform[0]);
    springY.jump(transform[1]);
  }, [geometry, transform, springX, springY, frameX, frameY, frameWidth, frameHeight]);

  useEffect(() => {
    let frame: number | null = null;
    const schedule = () => {
      if (frame !== null) return;
      frame = requestAnimationFrame(() => {
        frame = null;
        if (!syncActive.current) return;
        selfUpdate.current = true;
        const current = graphRef.current;
        void current.setViewport({
          x: springX.get(),
          y: springY.get(),
          zoom: current.getViewport().zoom,
        });
      });
    };
    const unsubscribeX = springX.on("change", schedule);
    const unsubscribeY = springY.on("change", schedule);
    return () => {
      unsubscribeX();
      unsubscribeY();
      if (frame !== null) cancelAnimationFrame(frame);
      if (syncTimer.current !== null) clearTimeout(syncTimer.current);
    };
  }, [springX, springY]);

  const setTarget = useCallback(
    (viewport: Viewport) => {
      if (reducedMotion) {
        springX.jump(viewport.x);
        springY.jump(viewport.y);
      } else {
        springX.set(viewport.x);
        springY.set(viewport.y);
      }
    },
    [reducedMotion, springX, springY],
  );
  const stopSyncLater = () => {
    if (syncTimer.current !== null) clearTimeout(syncTimer.current);
    syncTimer.current = setTimeout(() => {
      syncActive.current = false;
      syncTimer.current = null;
    }, 300);
  };
  const endDrag = (event: PointerEvent<HTMLDivElement>) => {
    drag.current = null;
    if (event.currentTarget.hasPointerCapture(event.pointerId))
      event.currentTarget.releasePointerCapture(event.pointerId);
    stopSyncLater();
  };

  return (
    <div className="nf-minimap-shell nodrag nopan nowheel" ref={nodeFlowWheelGuard}>
      <div className="nf-minimap-window">
        <MiniMap
          className="nf-minimap-native"
          zoomable={false}
          pannable={false}
          bgColor="rgba(24,24,27,.92)"
          nodeColor="rgba(90,90,99,.5)"
          nodeStrokeColor="rgba(255,255,255,.6)"
          nodeStrokeWidth={1}
          nodeBorderRadius={4}
          nodeClassName="nf-minimap-node"
          maskColor="transparent"
          maskStrokeColor="transparent"
          maskStrokeWidth={0}
          offsetScale={5}
          ariaLabel={t("workbench.minimap")}
        />
        <motion.div
          className="nf-minimap-viewport"
          style={{ x: frameX, y: frameY, width: frameWidth, height: frameHeight }}
        />
      </div>
      <div
        className="nf-minimap-pointer"
        aria-hidden
        onPointerDown={(event) => {
          event.stopPropagation();
          if (syncTimer.current !== null) clearTimeout(syncTimer.current);
          syncActive.current = true;
          const viewport = graph.getViewport();
          const rect = event.currentTarget.getBoundingClientRect();
          const point = { x: event.clientX - rect.left, y: event.clientY - rect.top };
          const frame = {
            x: frameX.get(),
            y: frameY.get(),
            width: frameWidth.get(),
            height: frameHeight.get(),
          };
          if (isNodeFlowMiniMapFramePoint(point, frame)) {
            event.currentTarget.setPointerCapture(event.pointerId);
            drag.current = {
              pointer: { x: event.clientX, y: event.clientY },
              viewport,
              frame,
            };
          } else {
            setTarget(
              getNodeFlowMiniMapClickViewport(point, mapping.current, viewport, { width, height }),
            );
            stopSyncLater();
          }
        }}
        onPointerMove={(event) => {
          const start = drag.current;
          if (!start) return;
          const delta = {
            x: event.clientX - start.pointer.x,
            y: event.clientY - start.pointer.y,
          };
          frameX.set(start.frame.x + delta.x);
          frameY.set(start.frame.y + delta.y);
          setTarget(getNodeFlowMiniMapDragViewport(delta, mapping.current.scale, start.viewport));
        }}
        onPointerUp={endDrag}
        onPointerLeave={endDrag}
        onPointerCancel={endDrag}
      />
    </div>
  );
}
