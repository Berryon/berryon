import { PauseIcon, PlayIcon } from "@phosphor-icons/react";
import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from "react";
import { useTranslation } from "react-i18next";
import { homeStudioStoryMedia } from "../../../marketing/data/locales/home-studio-story";
import { marketingAssetUrl } from "../../../marketing/lib/marketing-assets";
import { CdnImage } from "../common/cdn-image";
import { Button } from "../ui/button";

const slides = [
  { id: "mono", image: homeStudioStoryMedia.lookProfile },
  { id: "sill", image: "/login-showcase/sill-applications.webp" },
  { id: "garment", image: "/ai-image-models-for-fashion/garment-before.webp" },
  { id: "tram", image: "/login-showcase/last-tram.webp" },
  { id: "flower", image: "/cut-paper-collage/gerbera-after.webp" },
] as const;

function useMatches(query: string) {
  const subscribe = useCallback(
    (notify: () => void) => {
      const media = window.matchMedia(query);
      media.addEventListener("change", notify);
      return () => media.removeEventListener("change", notify);
    },
    [query],
  );
  return useSyncExternalStore(
    subscribe,
    () => window.matchMedia(query).matches,
    () => false,
  );
}

function Film({ playing, poster }: { playing: boolean; poster: string }) {
  const ref = useRef<HTMLVideoElement>(null);
  useEffect(() => {
    const video = ref.current;
    if (playing) void video?.play().catch(() => {});
    else video?.pause();
  }, [playing]);
  return (
    <video
      crossOrigin="anonymous"
      ref={ref}
      src={marketingAssetUrl("/login-showcase/last-tram.mp4")}
      poster={marketingAssetUrl(poster)}
      muted
      playsInline
      loop
      preload="none"
      className="absolute inset-0 size-full object-cover"
    />
  );
}

function DesktopShowcase() {
  const { t } = useTranslation("auth");
  const reduced = useMatches("(prefers-reduced-motion: reduce)");
  const [selected, select] = useState(0);
  const [visible, show] = useState(0);
  const [ready, setReady] = useState<ReadonlySet<number>>(() => new Set());
  const [hover, setHover] = useState(false);
  const [focused, setFocused] = useState(false);
  const [paused, setPaused] = useState(false);
  const playing = !reduced && !hover && !focused && !paused;
  useEffect(() => {
    if (ready.has(selected)) show(selected);
  }, [ready, selected]);
  useEffect(() => {
    if (!playing) return;
    const timer = setTimeout(() => select((selected + 1) % slides.length), 6500);
    return () => clearTimeout(timer);
  }, [selected, playing]);

  return (
    <section
      className="relative isolate col-start-1 row-start-1 overflow-hidden bg-card"
      aria-label={t("story.label")}
      onPointerEnter={() => setHover(true)}
      onPointerLeave={() => setHover(false)}
      onFocus={(event) => setFocused(event.target.matches(":focus-visible"))}
      onBlur={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget)) setFocused(false);
      }}
    >
      {slides.map(({ id, image }, index) => {
        const current = visible === index;
        const mounted = ready.has(index) || index === selected || current;
        return (
          <figure
            key={id}
            data-slide={id}
            data-visible={current}
            aria-hidden={!current}
            className="showcase-frame pointer-events-none absolute inset-0"
          >
            {mounted && (
              <CdnImage
                src={image}
                alt=""
                fetchPriority={index === 0 ? "high" : "auto"}
                onLoad={() => setReady((prev) => new Set([...prev, index]))}
                className="absolute inset-0 size-full object-cover"
              />
            )}
            {id === "garment" && (current || selected === index) && (
              <CdnImage
                src="/ai-image-models-for-fashion/garment-after.webp"
                alt=""
                className="showcase-reveal absolute inset-0 size-full object-cover"
                style={{ animationPlayState: current && playing ? "running" : "paused" }}
              />
            )}
            {id === "tram" && current && !reduced && <Film playing={playing} poster={image} />}
            <figcaption className="showcase-caption absolute inset-x-0 bottom-0 px-[clamp(1.5rem,3.5vw,4rem)] pb-[clamp(2rem,5vh,4rem)] pt-32 text-white">
              <p className="showcase-title text-balance text-[clamp(3.5rem,6.4vw,7rem)] font-semibold leading-[1] tracking-[-0.065em]">
                {t(`story.${id}.title`)}
              </p>
              <p className="mt-3 text-pretty text-[clamp(.875rem,1.05vw,1.125rem)] leading-snug">
                {t(`story.${id}.caption`)}
              </p>
            </figcaption>
          </figure>
        );
      })}
      <div className="absolute top-[clamp(1rem,3vh,2.5rem)] left-[clamp(1.5rem,3.5vw,4rem)] flex items-center gap-1 rounded-full bg-black/45 px-3 text-white backdrop-blur-md">
        {slides.map(({ id }, index) => (
          <Button
            type="button"
            variant="ghost"
            key={id}
            aria-label={t(`story.${id}.title`)}
            aria-pressed={visible === index}
            className="group h-10 w-7 rounded-none p-0 text-white hover:bg-transparent focus-visible:ring-white"
            onClick={() => select(index)}
          >
            <span className="h-[3px] w-full rounded-full bg-white/45 transition-colors group-hover:bg-white/80 group-aria-pressed:bg-white" />
          </Button>
        ))}
        {!reduced && (
          <Button
            type="button"
            variant="ghost"
            aria-label={t(paused ? "story.resume" : "story.pause")}
            onClick={() => setPaused(!paused)}
            className="ml-1 size-9 rounded-full p-0 text-white hover:bg-white/15 hover:text-white focus-visible:ring-white"
          >
            {paused ? <PlayIcon size={14} weight="fill" /> : <PauseIcon size={14} weight="fill" />}
          </Button>
        )}
      </div>
    </section>
  );
}

export function LoginShowcase() {
  return useMatches("(min-width: 768px)") ? <DesktopShowcase /> : null;
}
