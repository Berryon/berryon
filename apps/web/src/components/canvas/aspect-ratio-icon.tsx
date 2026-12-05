const RATIO_MAP: Record<string, [number, number]> = {
  "1:1": [1, 1],
  "3:2": [3, 2],
  "2:3": [2, 3],
  "4:3": [4, 3],
  "3:4": [3, 4],
  "5:4": [5, 4],
  "4:5": [4, 5],
  "16:9": [16, 9],
  "9:16": [9, 16],
  "21:9": [21, 9],
};

export function AspectRatioIcon({
  ratio,
  size = 28,
  active,
  className,
}: {
  ratio: string;
  size?: number;
  active?: boolean;
  className?: string;
}) {
  if (ratio === "auto") {
    // Dashed square to indicate automatic aspect ratio
    return (
      <svg
        width={size}
        height={size}
        viewBox={`0 0 ${size} ${size}`}
        className={className}
        aria-hidden="true"
      >
        <rect
          x={size * 0.15}
          y={size * 0.15}
          width={size * 0.7}
          height={size * 0.7}
          rx={2}
          ry={2}
          fill="none"
          stroke="currentColor"
          strokeWidth={1.5}
          strokeDasharray="3 2"
          opacity={active ? 1 : 0.5}
        />
      </svg>
    );
  }

  const [w, h] = RATIO_MAP[ratio] ?? [1, 1];
  const maxDim = size * 0.7;
  const scale = maxDim / Math.max(w, h);
  const rectW = Math.round(w * scale);
  const rectH = Math.round(h * scale);
  const x = (size - rectW) / 2;
  const y = (size - rectH) / 2;

  return (
    <svg
      width={size}
      height={size}
      viewBox={`0 0 ${size} ${size}`}
      className={className}
      aria-hidden="true"
    >
      <rect
        x={x}
        y={y}
        width={rectW}
        height={rectH}
        rx={2}
        ry={2}
        fill="none"
        stroke="currentColor"
        strokeWidth={1.5}
        opacity={active ? 1 : 0.5}
      />
    </svg>
  );
}
