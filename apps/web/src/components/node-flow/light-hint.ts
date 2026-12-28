export const LIGHT_SPOTS = {
  topLeft: { x: 0, y: 0 },
  above: { x: 0.5, y: 0 },
  topRight: { x: 1, y: 0 },
  left: { x: 0, y: 0.5 },
  front: { x: 0.5, y: 0.5 },
  right: { x: 1, y: 0.5 },
  back: { x: 0.5, y: 1 },
} as const;
export type LightDirection = keyof typeof LIGHT_SPOTS;
export const LIGHT_DIRECTIONS = Object.keys(LIGHT_SPOTS) as LightDirection[];

export function nearestLight(x: number, y: number): LightDirection {
  const distance = (key: LightDirection) =>
    Math.hypot(LIGHT_SPOTS[key].x - x, LIGHT_SPOTS[key].y - y);
  return LIGHT_DIRECTIONS.reduce((best, key) => (distance(key) < distance(best) ? key : best));
}

const ARROWS: Record<string, readonly [number, number]> = {
  ArrowLeft: [-0.5, 0],
  ArrowRight: [0.5, 0],
  ArrowUp: [0, -0.5],
  ArrowDown: [0, 0.5],
};

export function moveLight(from: LightDirection, key: string): LightDirection | null {
  const step = ARROWS[key];
  if (!step) return null;
  const { x, y } = LIGHT_SPOTS[from];
  const target = [x + step[0], y + step[1]] as const;
  if (target[0] < 0 || target[0] > 1 || target[1] < 0 || target[1] > 1) return from;
  return nearestLight(...target);
}

const byte = (value: number) => Math.round(Math.min(255, Math.max(0, value)));

export function kelvinColor(kelvin: number, alpha = 1): string {
  const t = kelvin / 100;
  const red = t <= 66 ? 255 : 329.7 * (t - 60) ** -0.1332;
  const green = t <= 66 ? 99.47 * Math.log(t) - 161.12 : 288.12 * (t - 60) ** -0.0755;
  const blue = t >= 66 ? 255 : 138.52 * Math.log(t - 10) - 305.04;
  return `rgb(${byte(red)} ${byte(green)} ${byte(blue)} / ${alpha})`;
}

export function kelvinTrack(min: number, max: number): string {
  const stops = Array.from({ length: 8 }, (_, index) =>
    kelvinColor(min + ((max - min) * index) / 7),
  );
  return `linear-gradient(to right, ${stops.join(", ")})`;
}

export function lightHint(direction: LightDirection, kelvin: number, strength: number) {
  const glow = kelvinColor(kelvin, Number((0.25 + (strength / 100) * 0.55).toFixed(2)));
  if (direction === "back")
    return `radial-gradient(ellipse at 50% 50%, transparent 45%, ${glow} 100%)`;
  const { x, y } = LIGHT_SPOTS[direction];
  const shade = Number(((strength / 100) * 0.45).toFixed(2));
  return [
    `radial-gradient(circle at ${x * 100}% ${y * 100}%, ${glow} 0%, transparent 65%)`,
    `radial-gradient(circle at ${(1 - x) * 100}% ${(1 - y) * 100}%, rgb(0 0 0 / ${direction === "front" ? 0 : shade}) 0%, transparent 70%)`,
  ].join(", ");
}
