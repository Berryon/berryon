const STAGE_CSS = `
.amg-kinetic { animation: amg-rise 1.8s ease-in-out infinite alternate; }
.amg-bar { transform-box: fill-box; transform-origin: center bottom; animation: amg-grow 1.7s ease-in-out infinite alternate; }
.amg-draw { stroke-dasharray: 640; stroke-dashoffset: 640; animation: amg-draw 2.4s ease-in-out infinite alternate; }
.amg-mark { transform-box: fill-box; transform-origin: center; animation: amg-mark 2.1s ease-in-out infinite alternate; }
.amg-play { animation: amg-play 3.4s linear infinite alternate; }
@keyframes amg-rise { from { transform: translateY(22px); opacity: 0.15; } to { transform: translateY(0); opacity: 1; } }
@keyframes amg-grow { from { transform: scaleY(0.18); } to { transform: scaleY(1); } }
@keyframes amg-draw { to { stroke-dashoffset: 0; } }
@keyframes amg-mark { from { transform: scale(0.7) rotate(-8deg); opacity: 0.3; } to { transform: scale(1) rotate(0deg); opacity: 1; } }
@keyframes amg-play { to { transform: translateX(360px); } }
@media (prefers-reduced-motion: reduce) {
  .amg-kinetic, .amg-bar, .amg-draw, .amg-mark, .amg-play { animation: none; }
  .amg-kinetic, .amg-mark { opacity: 1; transform: none; }
  .amg-bar { transform: none; }
  .amg-draw { stroke-dashoffset: 0; }
}
`;

export const motionGraphicsDemoVariants = ["kinetic", "chart", "logo"] as const;
export type MotionGraphicsDemoVariant = (typeof motionGraphicsDemoVariants)[number];

export function MotionGraphicsStyles() {
  return <style>{STAGE_CSS}</style>;
}

export function MotionGraphicsDemo({
  caption,
  kicker,
  title,
  variant,
  word,
}: {
  caption: string;
  kicker: string;
  title: string;
  variant: MotionGraphicsDemoVariant;
  word: string;
}) {
  return (
    <figure className="min-w-0">
      <div className="overflow-hidden rounded-xl border border-border bg-card text-foreground">
        {variant === "kinetic" ? <KineticStill word={word} /> : null}
        {variant === "chart" ? <ChartStill /> : null}
        {variant === "logo" ? <LogoStill /> : null}
      </div>
      <figcaption className="mt-3">
        <p className="text-xs font-bold tracking-[0.16em] text-muted-foreground">{kicker}</p>
        <h2 className="mt-1 font-medium">{title}</h2>
        <p className="mt-1 text-sm leading-6 text-muted-foreground">{caption}</p>
      </figcaption>
    </figure>
  );
}

function KineticStill({ word }: { word: string }) {
  const chars = [...word];
  const step = chars.length > 3 ? 78 : 120;
  const origin = 240 - ((chars.length - 1) * step) / 2;
  const glyphs = chars.map((char, index) => ({
    char,
    delay: `${index * 0.14}s`,
    x: origin + index * step,
  }));
  return (
    <svg aria-hidden="true" className="aspect-[4/3] w-full" viewBox="0 0 480 360">
      <rect fill="currentColor" height="360" opacity="0.04" width="480" />
      {glyphs.map((glyph) => (
        <text
          className="amg-kinetic"
          fill="currentColor"
          fontFamily="ui-sans-serif, system-ui, sans-serif"
          fontSize={chars.length > 3 ? "92" : "120"}
          fontWeight="600"
          key={glyph.x}
          style={{ animationDelay: glyph.delay }}
          textAnchor="middle"
          x={glyph.x}
          y="214"
        >
          {glyph.char}
        </text>
      ))}
      <line stroke="currentColor" strokeOpacity="0.35" x1="40" x2="440" y1="300" y2="300" />
      <g className="amg-play">
        <line stroke="currentColor" x1="48" x2="48" y1="286" y2="318" />
      </g>
    </svg>
  );
}

function ChartStill() {
  const bars = [78, 132, 96, 168, 124];
  return (
    <svg aria-hidden="true" className="aspect-[4/3] w-full" viewBox="0 0 480 360">
      <rect fill="currentColor" height="360" opacity="0.04" width="480" />
      <line stroke="currentColor" strokeOpacity="0.35" x1="48" x2="432" y1="268" y2="268" />
      {bars.map((height, index) => (
        <rect
          className="amg-bar"
          fill="currentColor"
          height={height}
          key={height}
          opacity={index % 2 === 0 ? 0.88 : 0.45}
          style={{ animationDelay: `${index * -0.22}s` }}
          width="36"
          x={64 + index * 76}
          y={268 - height}
        />
      ))}
      <polyline
        className="amg-draw"
        fill="none"
        points="82,210 158,156 234,188 310,112 386,146"
        stroke="currentColor"
        strokeWidth="3"
      />
      <line stroke="currentColor" strokeOpacity="0.35" x1="40" x2="440" y1="300" y2="300" />
      <g className="amg-play">
        <line stroke="currentColor" x1="48" x2="48" y1="286" y2="318" />
      </g>
    </svg>
  );
}

function LogoStill() {
  return (
    <svg aria-hidden="true" className="aspect-[4/3] w-full" viewBox="0 0 480 360">
      <rect fill="currentColor" height="360" opacity="0.04" width="480" />
      <circle
        className="amg-draw"
        cx="240"
        cy="156"
        fill="none"
        r="92"
        stroke="currentColor"
        strokeWidth="2"
      />
      <g className="amg-mark">
        <circle cx="240" cy="156" fill="none" r="48" stroke="currentColor" strokeWidth="10" />
        <rect fill="currentColor" height="16" width="56" x="212" y="148" />
        <rect fill="currentColor" height="64" width="16" x="232" y="124" />
      </g>
      <line stroke="currentColor" strokeOpacity="0.35" x1="40" x2="440" y1="300" y2="300" />
      <g className="amg-play">
        <line stroke="currentColor" x1="48" x2="48" y1="286" y2="318" />
      </g>
    </svg>
  );
}
