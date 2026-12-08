import { lazy, Suspense, useCallback, useEffect, useRef, useState } from "react";
import { ErrorBoundary } from "@/components/error-boundary";
import { type HomeDemoLocale, homeDemoCopy } from "../../../data/locales/home-demo";
import { DEMO_DURATION, DEMO_STILLS } from "./home-demo-timing";

const HomeDemoStage = lazy(() => import("./HomeDemoStage"));

/** Mirrors HomeDemoStage's STAGE_SIZE without importing the heavy stage module. */
const STAGE = { width: 1440, height: 900 } as const;
const FADE_OUT = 700;
const FADE_IN = 450;

declare global {
  interface Window {
    /** Set when the demo stage has mounted; scripts/home-demo/capture.mjs waits for it. */
    __homeDemoReady?: boolean;
    /** Installed by scripts/home-demo/virtual-time.js during film capture. */
    __virtualTime?: { isRunning: () => boolean };
  }
}

function usePrefersReducedMotion() {
  const [reduced, setReduced] = useState(false);
  useEffect(() => {
    const query = window.matchMedia("(prefers-reduced-motion: reduce)");
    setReduced(query.matches);
    const onChange = () => setReduced(query.matches);
    query.addEventListener("change", onChange);
    return () => query.removeEventListener("change", onChange);
  }, []);
  return reduced;
}

/**
 * Elapsed demo time. Live: loops, and pauses while off-screen or in a background tab.
 * Film: starts at 0 once the capture script starts its virtual clock, and never loops.
 */
function useDemoClock({
  film,
  running,
  frozenAt,
}: {
  film: boolean;
  running: boolean;
  frozenAt: number | null;
}) {
  const [t, setT] = useState(frozenAt ?? 0);
  const elapsedRef = useRef(0);

  useEffect(() => {
    if (frozenAt !== null) {
      setT(frozenAt);
      return;
    }
    if (!running) return;
    let raf = 0;
    let last: number | null = null;
    const tick = () => {
      // Read the clock rather than the rAF timestamp: a callback queued before the film
      // capture froze time still arrives with a real timestamp.
      const now = performance.now();
      if (film && !window.__virtualTime?.isRunning()) {
        raf = requestAnimationFrame(tick);
        return;
      }
      if (film) {
        elapsedRef.current = Math.min(now, DEMO_DURATION);
      } else {
        elapsedRef.current =
          (elapsedRef.current + (last === null ? 0 : now - last)) % DEMO_DURATION;
        last = now;
      }
      setT(elapsedRef.current);
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [film, running, frozenAt]);

  return t;
}

function useInView(ref: React.RefObject<HTMLElement | null>) {
  const [inView, setInView] = useState(false);
  useEffect(() => {
    const node = ref.current;
    if (!node) return;
    const observer = new IntersectionObserver(([entry]) => setInView(entry.isIntersecting), {
      rootMargin: "120px",
    });
    observer.observe(node);
    return () => observer.disconnect();
  }, [ref]);
  return inView;
}

function usePageVisible() {
  const [visible, setVisible] = useState(true);
  useEffect(() => {
    const onChange = () => setVisible(document.visibilityState === "visible");
    onChange();
    document.addEventListener("visibilitychange", onChange);
    return () => document.removeEventListener("visibilitychange", onChange);
  }, []);
  return visible;
}

export interface HomeDemoProps {
  locale: HomeDemoLocale;
  /** Film capture: no loop, no pausing, no fades; time comes from the virtual clock. */
  film?: boolean;
  /** Hold one moment of the script (ms). For reviewing frames in the dev lab. */
  at?: number;
  /** Render a poster moment: frozen, no cursor, no playback. Used by stills.mjs. */
  still?: keyof typeof DEMO_STILLS;
  /** Film footage: the bare app at 1:1, no frame or shadow, with a large cursor. */
  footage?: boolean;
  className?: string;
}

/** Cursor size for film footage: about 5% of a 1080p frame once the app is placed in it. */
const FOOTAGE_CURSOR_SCALE = 2.2;

/** Below this frame width the live demo is too small to read; show the finished board. */
const MIN_LIVE_WIDTH = 640;

/**
 * Homepage product demo. Renders a poster on the server, then loads Berryon's real canvas and
 * Agent components on the client and plays the scripted MONO Air launch over it. Phones and
 * reduced-motion visitors get a still of the finished board instead of the live demo.
 */
export function HomeDemo({
  locale,
  film = false,
  at,
  still,
  footage = false,
  className,
}: HomeDemoProps) {
  const copy = homeDemoCopy[locale];
  const frameRef = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState<number | null>(null);
  const [mounted, setMounted] = useState(false);
  const [ready, setReady] = useState(false);
  const inView = useInView(frameRef);
  const pageVisible = usePageVisible();
  const reducedMotion = usePrefersReducedMotion();

  useEffect(() => {
    const node = frameRef.current;
    if (!node) return;
    const observer = new ResizeObserver(([entry]) => setWidth(entry.contentRect.width));
    observer.observe(node);
    return () => observer.disconnect();
  }, []);

  const scale = footage || width === null ? 1 : Math.min(1, width / STAGE.width);
  const review = film || at !== undefined || still !== undefined;
  const boardOnly = !review && (reducedMotion || (width !== null && width < MIN_LIVE_WIDTH));

  // Mount the heavy stage once it is near the viewport (the hero is, right after hydration).
  useEffect(() => {
    if (review || (inView && !boardOnly && width !== null)) setMounted(true);
  }, [review, inView, boardOnly, width]);

  const handleReady = useCallback(() => {
    setReady(true);
    window.__homeDemoReady = true;
  }, []);

  const t = useDemoClock({
    film,
    running: ready && (film || (inView && pageVisible)),
    frozenAt: still ? DEMO_STILLS[still] : (at ?? null),
  });

  const opacity = review ? 1 : Math.min(1, t / FADE_IN, (DEMO_DURATION - t) / FADE_OUT);
  // Plain paths: once published, the CDN redirect serves them without loading the asset manifest.
  const poster = `/home-demo/${boardOnly ? "board" : "start"}-${locale}.webp`;

  return (
    <div
      ref={frameRef}
      className={className}
      style={{ width: "100%", aspectRatio: `${STAGE.width} / ${STAGE.height}` }}
    >
      <div
        className={
          footage
            ? "relative size-full overflow-hidden bg-[hsl(240_8%_8%)]"
            : "relative size-full overflow-hidden rounded-[18px] bg-[hsl(240_8%_8%)] shadow-[0_40px_120px_rgba(20,16,8,0.32)]"
        }
      >
        {review ? null : (
          <img
            src={poster}
            alt=""
            decoding="async"
            className="absolute inset-0 size-full max-w-none object-cover"
          />
        )}
        {mounted && !boardOnly ? (
          <div
            // The demo is decorative and scripted; keep it out of the tab order and the a11y tree.
            aria-hidden
            inert
            className="absolute top-0 left-0 origin-top-left select-none"
            style={{
              width: STAGE.width,
              height: STAGE.height,
              transform: `scale(${scale})`,
              opacity: ready ? opacity : 0,
              transition: review ? undefined : "opacity 300ms ease-out",
            }}
          >
            {/* A demo failure must leave the poster in place, never break the homepage. */}
            <ErrorBoundary fallback={<div />}>
              <Suspense fallback={null}>
                <HomeDemoStage
                  copy={copy}
                  t={t}
                  still={still !== undefined}
                  cursorScale={footage ? FOOTAGE_CURSOR_SCALE : 1}
                  onReady={handleReady}
                />
              </Suspense>
            </ErrorBoundary>
          </div>
        ) : null}
      </div>
    </div>
  );
}
