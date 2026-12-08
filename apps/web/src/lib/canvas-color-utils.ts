export function normalizeHexColor(input: string): string | null {
  const hex = input.trim().toUpperCase();
  if (/^#[0-9A-F]{6}$/.test(hex)) return hex;
  if (/^#[0-9A-F]{3}$/.test(hex)) return `#${Array.from(hex.slice(1), (c) => c + c).join("")}`;
  return null;
}

function rgb(hex: string) {
  const color = normalizeHexColor(hex);
  if (!color) return null;
  return [1, 3, 5].map((i) => Number.parseInt(color.slice(i, i + 2), 16) / 255);
}

export function hexToHsv(hex: string) {
  const channels = rgb(hex);
  if (!channels) return null;
  const [r, g, b] = channels;
  const max = Math.max(r, g, b),
    min = Math.min(r, g, b),
    delta = max - min;
  let hue = 0;
  if (delta) {
    if (max === r) hue = (g - b) / delta;
    else if (max === g) hue = 2 + (b - r) / delta;
    else hue = 4 + (r - g) / delta;
  }
  return { h: (hue * 60 + 360) % 360, s: max ? (delta / max) * 100 : 0, v: max * 100 };
}

export function hsvToHex(h: number, s: number, v: number): string {
  const hue = Number.isFinite(h) ? ((h % 360) + 360) % 360 : 0;
  const percent = (n: number) => (Number.isFinite(n) ? Math.max(0, Math.min(100, n)) / 100 : 0);
  const value = percent(v),
    saturation = percent(s);
  // Each channel follows the same six-sector HSV ramp, shifted by two sectors.
  const channel = (offset: number) => {
    const k = (offset + hue / 60) % 6;
    const level = value - value * saturation * Math.max(0, Math.min(k, 4 - k, 1));
    return Math.round(level * 255)
      .toString(16)
      .padStart(2, "0");
  };
  return `#${channel(5)}${channel(3)}${channel(1)}`.toUpperCase();
}

export function deriveCanvasDotColor(backgroundHex: string): string {
  const [r, g, b] = (rgb(backgroundHex) ?? [1, 1, 1]).map((c) =>
    c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4,
  );
  const luminance = 0.2126 * r + 0.7152 * g + 0.0722 * b;
  return luminance > 0.179 ? "rgba(0, 0, 0, 0.16)" : "rgba(255, 255, 255, 0.22)";
}
