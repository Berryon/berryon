export interface CameraAngle {
  horizontal: number;
  vertical: number;
  distance: number;
}

export const CAMERA_LIMITS = {
  horizontal: { min: -180, max: 180 },
  vertical: { min: -30, max: 90 },
  distance: { min: 50, max: 200 },
  step: 5,
} as const;

const clamp = (value: number, { min, max }: { min: number; max: number }) =>
  Math.min(max, Math.max(min, value));
const snap = (value: number) => Math.round(value / CAMERA_LIMITS.step) * CAMERA_LIMITS.step || 0;

export function wrapHorizontal(value: number): number {
  const wrapped = snap(((((value + 180) % 360) + 360) % 360) - 180);
  return wrapped === -180 && value > 0 ? 180 : wrapped;
}

export const clampVertical = (value: number) => clamp(snap(value), CAMERA_LIMITS.vertical);
export const clampDistance = (value: number) => clamp(snap(value), CAMERA_LIMITS.distance);

const DEGREES_PER_PIXEL = 0.9;

export function dragCamera(start: CameraAngle, dx: number, dy: number): CameraAngle {
  return {
    ...start,
    horizontal: wrapHorizontal(start.horizontal + dx * DEGREES_PER_PIXEL),
    vertical: clampVertical(start.vertical - dy * DEGREES_PER_PIXEL),
  };
}

const radians = (degrees: number) => (degrees * Math.PI) / 180;
const reach = (distance: number) =>
  0.62 + (0.38 * (distance - CAMERA_LIMITS.distance.min)) / (200 - CAMERA_LIMITS.distance.min);

export interface CameraPoint {
  x: number;
  y: number;
  scale: number;
  behind: boolean;
}

const RING_TILT = 0.34;

export function projectCamera({ horizontal, vertical, distance }: CameraAngle): CameraPoint {
  const radius = reach(distance);
  const ground = Math.cos(radians(vertical)) * radius;
  const depth = Math.cos(radians(horizontal)) * ground;
  return {
    x: Math.sin(radians(horizontal)) * ground,
    y: depth * RING_TILT - Math.sin(radians(vertical)) * radius * 0.9,
    scale: 0.9 + depth * 0.2,
    behind: depth < -0.05,
  };
}

export const cameraRing = (distance: number) => ({
  x: reach(distance),
  y: reach(distance) * RING_TILT,
});

export function describeCamera({ horizontal, vertical, distance }: CameraAngle) {
  const degrees = Math.abs(horizontal);
  let side: "front" | "back" | "left" | "right" = horizontal > 0 ? "right" : "left";
  if (degrees === 0) side = "front";
  else if (degrees === 180) side = "back";
  let height: "low" | "eye" | "high" | "top" = "eye";
  if (vertical <= -10) height = "low";
  else if (vertical >= 75) height = "top";
  else if (vertical >= 15) height = "high";
  let shot: "close" | "medium" | "wide" = "medium";
  if (distance < 80) shot = "close";
  else if (distance > 130) shot = "wide";
  return { side, degrees, height, shot };
}
