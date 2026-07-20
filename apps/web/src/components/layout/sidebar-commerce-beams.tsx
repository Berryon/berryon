import { useEffect, useRef } from "react";

const CANVAS_WIDTH = 320;
const CANVAS_HEIGHT = 180;
const BEAM_COUNT = 16;
const FRAME_INTERVAL_MS = 48;
const STATIC_FRAME_SECONDS = 8.4;
const BEAM_HUE_START = 190;
const BEAM_HUE_RANGE = 34;

interface Beam {
  x: number;
  y: number;
  width: number;
  length: number;
  angle: number;
  speed: number;
  opacity: number;
  hue: number;
  pulse: number;
  pulseSpeed: number;
}

function createSeededRandom(seed: number) {
  let state = seed >>> 0;

  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let value = state;
    value = Math.imul(value ^ (value >>> 15), 1 | value);
    value ^= value + Math.imul(value ^ (value >>> 7), 61 | value);
    return ((value ^ (value >>> 14)) >>> 0) / 4294967296;
  };
}

function createBeam(index: number, random: () => number): Beam {
  const column = index % 4;
  const columnWidth = CANVAS_WIDTH / 4;

  return {
    x: column * columnWidth + columnWidth * (0.2 + random() * 0.75),
    y: -CANVAS_HEIGHT * 1.5 + random() * CANVAS_HEIGHT * 3.6,
    width: 24 + random() * 46,
    length: CANVAS_HEIGHT * (2.15 + random() * 0.65),
    angle: -39 + random() * 11,
    speed: 0.12 + random() * 0.18,
    opacity: 0.1 + random() * 0.13,
    hue: BEAM_HUE_START + random() * BEAM_HUE_RANGE,
    pulse: random() * Math.PI * 2,
    pulseSpeed: 0.42 + random() * 0.48,
  };
}

function resetBeam(beam: Beam, index: number, random: () => number) {
  const column = index % 4;
  const columnWidth = CANVAS_WIDTH / 4;

  beam.x = column * columnWidth + columnWidth * (0.16 + random() * 0.8);
  beam.y = CANVAS_HEIGHT + 36 + random() * 80;
  beam.width = 30 + random() * 52;
  beam.speed = 0.1 + random() * 0.18;
  beam.opacity = 0.12 + random() * 0.1;
  beam.hue = BEAM_HUE_START + (index / (BEAM_COUNT - 1)) * BEAM_HUE_RANGE;
}

function drawBeam(context: CanvasRenderingContext2D, beam: Beam, elapsedSeconds: number) {
  context.save();
  context.translate(beam.x, beam.y);
  context.rotate((beam.angle * Math.PI) / 180);

  const pulsingOpacity =
    beam.opacity * (0.84 + Math.sin(beam.pulse + elapsedSeconds * beam.pulseSpeed) * 0.16);
  const gradient = context.createLinearGradient(0, 0, 0, beam.length);

  gradient.addColorStop(0, `hsla(${beam.hue}, 85%, 65%, 0)`);
  gradient.addColorStop(0.1, `hsla(${beam.hue}, 85%, 65%, ${pulsingOpacity * 0.5})`);
  gradient.addColorStop(0.4, `hsla(${beam.hue}, 85%, 65%, ${pulsingOpacity})`);
  gradient.addColorStop(0.6, `hsla(${beam.hue}, 85%, 65%, ${pulsingOpacity})`);
  gradient.addColorStop(0.9, `hsla(${beam.hue}, 85%, 65%, ${pulsingOpacity * 0.5})`);
  gradient.addColorStop(1, `hsla(${beam.hue}, 85%, 65%, 0)`);

  context.fillStyle = gradient;
  context.fillRect(-beam.width / 2, 0, beam.width, beam.length);
  context.restore();
}

function renderBeams(
  context: CanvasRenderingContext2D,
  beams: Beam[],
  elapsedSeconds: number,
  deltaSeconds: number,
  random: () => number,
) {
  context.clearRect(0, 0, CANVAS_WIDTH, CANVAS_HEIGHT);
  context.save();
  context.filter = "blur(18px)";
  context.globalCompositeOperation = "screen";

  beams.forEach((beam, index) => {
    beam.y -= beam.speed * deltaSeconds * 60;
    if (beam.y + beam.length < -40) resetBeam(beam, index, random);
    drawBeam(context, beam, elapsedSeconds);
  });

  context.restore();
}

export function SidebarCommerceBeams() {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    const context = canvas?.getContext("2d", { alpha: true });
    if (!canvas || !context) return;

    const pixelRatio = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = CANVAS_WIDTH * pixelRatio;
    canvas.height = CANVAS_HEIGHT * pixelRatio;
    context.setTransform(pixelRatio, 0, 0, pixelRatio, 0, 0);

    const random = createSeededRandom(0xbea75);
    const beams = Array.from({ length: BEAM_COUNT }, (_, index) => createBeam(index, random));
    const motionQuery = window.matchMedia("(prefers-reduced-motion: reduce)");
    const supportsIntersectionObserver = "IntersectionObserver" in window;
    let animationFrameId: number | null = null;
    let elementIsVisible = !supportsIntersectionObserver;
    let reducedMotion = motionQuery.matches;
    let lastFrameTime = 0;

    const shouldAnimate = () =>
      !reducedMotion && elementIsVisible && document.visibilityState === "visible";

    const stop = () => {
      if (animationFrameId === null) return;
      window.cancelAnimationFrame(animationFrameId);
      animationFrameId = null;
    };

    const tick = (time: number) => {
      animationFrameId = null;
      if (!shouldAnimate()) return;

      if (time - lastFrameTime >= FRAME_INTERVAL_MS) {
        const deltaSeconds = lastFrameTime === 0 ? 0 : (time - lastFrameTime) / 1000;
        renderBeams(context, beams, time / 1000, deltaSeconds, random);
        lastFrameTime = time;
      }

      animationFrameId = window.requestAnimationFrame(tick);
    };

    const syncAnimation = () => {
      if (shouldAnimate() && animationFrameId === null) {
        animationFrameId = window.requestAnimationFrame(tick);
        return;
      }
      if (!shouldAnimate()) stop();
    };

    const handleVisibilityChange = () => syncAnimation();
    const handleMotionChange = (event: MediaQueryListEvent) => {
      reducedMotion = event.matches;
      if (reducedMotion) {
        stop();
        renderBeams(context, beams, STATIC_FRAME_SECONDS, 0, random);
        return;
      }
      lastFrameTime = 0;
      syncAnimation();
    };

    const intersectionObserver = supportsIntersectionObserver
      ? new window.IntersectionObserver((entries) => {
          const entry = entries.find((candidate) => candidate.target === canvas);
          if (!entry) return;
          elementIsVisible = entry.isIntersecting && entry.intersectionRatio > 0;
          syncAnimation();
        })
      : null;

    renderBeams(context, beams, STATIC_FRAME_SECONDS, 0, random);
    document.addEventListener("visibilitychange", handleVisibilityChange);
    motionQuery.addEventListener("change", handleMotionChange);
    intersectionObserver?.observe(canvas);
    syncAnimation();

    return () => {
      document.removeEventListener("visibilitychange", handleVisibilityChange);
      motionQuery.removeEventListener("change", handleMotionChange);
      intersectionObserver?.disconnect();
      stop();
    };
  }, []);

  return (
    <>
      <canvas
        ref={canvasRef}
        aria-hidden={true}
        tabIndex={-1}
        data-sidebar-commerce-beams
        className="pointer-events-none absolute -inset-[14%] z-0 h-[128%] w-[128%] opacity-95 [filter:saturate(1.08)] transition-opacity duration-300 group-hover:opacity-100"
      />
      <span
        aria-hidden={true}
        className="pointer-events-none absolute inset-0 z-[1] bg-[radial-gradient(circle_at_16%_8%,rgba(69,181,208,0.13),transparent_42%),radial-gradient(circle_at_88%_86%,rgba(57,119,194,0.12),transparent_46%),linear-gradient(145deg,rgba(6,9,13,0.06),rgba(3,4,8,0.42))]"
      />
    </>
  );
}
