import { VideoCameraIcon } from "@phosphor-icons/react";
import { type PointerEvent, useEffect, useId, useRef } from "react";
import { useTranslation } from "react-i18next";
import { CdnImage } from "@/components/common/cdn-image";
import { cn } from "@/lib/utils";
import {
  CAMERA_LIMITS,
  type CameraAngle,
  cameraRing,
  clampDistance,
  clampVertical,
  describeCamera,
  dragCamera,
  projectCamera,
  wrapHorizontal,
} from "./camera-angle";
import { ToolRange } from "./media-tool-dialog";

const STAGE = { width: 268, height: 196, centerY: 112, reachX: 112, reachY: 100 };

export function useCameraDescription() {
  const { t } = useTranslation("nodeFlow");
  return (camera: CameraAngle) => {
    const { side, degrees, height, shot } = describeCamera(camera);
    return [
      t(`camera.${side}`, { degrees }),
      t(`camera.height.${height}`),
      t(`camera.shot.${shot}`),
    ].join(t("camera.separator"));
  };
}

export function AngleOrbit({
  image,
  camera,
  disabled = false,
  onChange,
}: {
  image: string;
  camera: CameraAngle;
  disabled?: boolean;
  onChange: (camera: CameraAngle) => void;
}) {
  const { t } = useTranslation("nodeFlow");
  const describe = useCameraDescription();
  const readoutId = useId();
  const stage = useRef<HTMLDivElement>(null);
  const horizontal = useRef<HTMLInputElement>(null);
  const drag = useRef<{ pointer: number; x: number; y: number; camera: CameraAngle } | null>(null);
  const live = useRef({ camera, disabled, onChange });
  live.current = { camera, disabled, onChange };
  useEffect(() => {
    const element = stage.current;
    if (!element) return;
    const onWheel = (event: WheelEvent) => {
      const current = live.current;
      if (current.disabled || !event.deltaY) return;
      event.preventDefault();
      event.stopPropagation();
      const step = event.deltaY > 0 ? CAMERA_LIMITS.step : -CAMERA_LIMITS.step;
      current.onChange({
        ...current.camera,
        distance: clampDistance(current.camera.distance + step),
      });
    };
    element.addEventListener("wheel", onWheel, { passive: false });
    return () => element.removeEventListener("wheel", onWheel);
  }, []);
  const point = projectCamera(camera);
  const ring = cameraRing(camera.distance);
  const centerX = STAGE.width / 2;
  const x = centerX + point.x * STAGE.reachX;
  const y = STAGE.centerY + point.y * STAGE.reachY;
  const nudge = (dx: number, dy: number) =>
    onChange({
      ...camera,
      horizontal: wrapHorizontal(camera.horizontal + dx),
      vertical: clampVertical(camera.vertical + dy),
    });
  const endDrag = (event: PointerEvent) => {
    if (drag.current?.pointer === event.pointerId) drag.current = null;
  };
  return (
    <div className="grid gap-3">
      <div
        ref={stage}
        data-angle-orbit
        className={cn(
          "relative touch-none select-none overflow-hidden rounded-[10px] bg-muted/40 shadow-[inset_0_0_0_1px_hsl(var(--border)/0.7)] has-[input:focus-visible]:ring-2 has-[input:focus-visible]:ring-ring",
          disabled ? "opacity-50" : "cursor-grab active:cursor-grabbing",
        )}
        style={{ height: STAGE.height, maxWidth: STAGE.width }}
        onPointerDown={(event) => {
          if (disabled || event.button !== 0 || drag.current) return;
          event.preventDefault();
          event.currentTarget.setPointerCapture(event.pointerId);
          horizontal.current?.focus({ preventScroll: true, focusVisible: false } as FocusOptions);
          drag.current = { pointer: event.pointerId, x: event.clientX, y: event.clientY, camera };
        }}
        onPointerMove={(event) => {
          const start = drag.current;
          if (start?.pointer !== event.pointerId) return;
          onChange({
            ...dragCamera(start.camera, event.clientX - start.x, event.clientY - start.y),
            distance: camera.distance,
          });
        }}
        onPointerUp={endDrag}
        onPointerCancel={endDrag}
        onLostPointerCapture={endDrag}
      >
        <svg
          viewBox={`0 0 ${STAGE.width} ${STAGE.height}`}
          className="pointer-events-none absolute inset-0 h-full w-full text-foreground"
          aria-hidden="true"
        >
          <ellipse
            cx={centerX}
            cy={STAGE.centerY}
            rx={ring.x * STAGE.reachX}
            ry={ring.y * STAGE.reachY}
            fill="none"
            stroke="currentColor"
            strokeOpacity={0.25}
            strokeDasharray="3 4"
          />
          <line
            x1={x}
            y1={y}
            x2={centerX}
            y2={STAGE.centerY - 16}
            stroke="currentColor"
            strokeOpacity={0.45}
          />
        </svg>
        <div
          className="absolute h-[76px] w-[60px] overflow-hidden rounded-md bg-accent shadow-lg ring-1 ring-border"
          style={{ left: centerX - 30, top: STAGE.centerY - 60, zIndex: 2 }}
        >
          <CdnImage src={image} alt="" draggable={false} className="h-full w-full object-cover" />
        </div>
        <span
          className="absolute grid size-8 place-items-center rounded-full bg-foreground text-background shadow-md motion-safe:transition-[left,top,transform] motion-safe:duration-75"
          style={{
            left: x - 16,
            top: y - 16,
            zIndex: point.behind ? 1 : 3,
            transform: `scale(${point.scale})`,
            opacity: point.behind ? 0.7 : 1,
          }}
        >
          <VideoCameraIcon
            className="size-4"
            weight="fill"
            style={{ transform: x > centerX ? "scaleX(-1)" : undefined }}
          />
        </span>
        <input
          ref={horizontal}
          type="range"
          className="sr-only"
          disabled={disabled}
          aria-label={t("aiEdit.horizontal")}
          aria-valuetext={describe(camera)}
          {...CAMERA_LIMITS.horizontal}
          step={CAMERA_LIMITS.step}
          value={camera.horizontal}
          onChange={(event) =>
            onChange({ ...camera, horizontal: event.currentTarget.valueAsNumber })
          }
          onKeyDown={(event) => {
            const step = CAMERA_LIMITS.step * (event.shiftKey ? 3 : 1);
            const moves: Record<string, [number, number]> = {
              ArrowLeft: [-step, 0],
              ArrowRight: [step, 0],
              ArrowUp: [0, step],
              ArrowDown: [0, -step],
            };
            const move = moves[event.key];
            if (!move) return;
            event.preventDefault();
            nudge(...move);
          }}
        />
        <input
          type="range"
          className="sr-only"
          disabled={disabled}
          aria-label={t("aiEdit.vertical")}
          aria-valuetext={describe(camera)}
          {...CAMERA_LIMITS.vertical}
          step={CAMERA_LIMITS.step}
          value={camera.vertical}
          onChange={(event) => onChange({ ...camera, vertical: event.currentTarget.valueAsNumber })}
        />
      </div>
      <p id={readoutId} className="text-center text-xs font-medium" aria-live="polite">
        {describe(camera)}
      </p>
      <ToolRange
        label={t("aiEdit.distance")}
        value={camera.distance}
        disabled={disabled}
        onChange={(distance) => onChange({ ...camera, distance })}
        min={CAMERA_LIMITS.distance.min}
        max={CAMERA_LIMITS.distance.max}
        step={CAMERA_LIMITS.step}
        format={(distance) => t(`camera.shot.${describeCamera({ ...camera, distance }).shot}`)}
      />
    </div>
  );
}
