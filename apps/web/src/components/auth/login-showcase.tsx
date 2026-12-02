import { PauseIcon, PlayIcon } from "@phosphor-icons/react";
import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from "react";
import { useTranslation } from "react-i18next";
import { marketingAssetUrl } from "../../../marketing/lib/marketing-assets";
import { CdnImage } from "../common/cdn-image";
import { Button } from "../ui/button";
import { ShowcaseComparison } from "./login-showcase-comparison";

const slides = [
  {
    id: "mono",
    image: "/login-showcase/v2/mono-after.webp",
    before: "/login-showcase/v2/mono-before.webp",
  },
  { id: "sill", image: "/login-showcase/sill-applications.webp" },
  {
    id: "cover",
    image: "/login-showcase/v2/cover-after.webp",
    before: "/login-showcase/v2/cover-before.webp",
  },
  {
    id: "product",
    image: "/login-showcase/v2/product-after.webp",
    before: "/login-showcase/v2/product-before.webp",
  },
  {
    id: "removal",
    image: "/login-showcase/v2/removal-after.webp",
    before: "/login-showcase/v2/removal-before.webp",
    point: { x: 0.752, y: 0.673 },
  },
  { id: "tram", image: "/login-showcase/last-tram.webp" },
] as const;

const slideDuration = 6500;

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
      className="showcase-still"
    />
  );
}

function DesktopShowcase() {
  const { t } = useTranslation("auth");
  const reduced = useMatches("(prefers-reduced-motion: reduce)");
  const [request, setRequest] = useState({ index: 0, automatic: false });
  const selected = request.index;
  const [visible, show] = useState(0);
  const [media, setMedia] = useState<Partial<Record<number, "loaded" | "failed">>>({});
  const [hover, setHover] = useState(false);
  const [focused, setFocused] = useState(false);
  const [paused, setPaused] = useState(false);
  const playing = !reduced && !hover && !focused && !paused;
  const selection = media[selected];

  useEffect(() => {
    if (selection === "loaded" && (!request.automatic || playing)) show(selected);
  }, [selection, selected, request.automatic, playing]);

  useEffect(() => {
    if (!playing || !selection) return;
    const timer = setTimeout(
      () => setRequest({ index: (selected + 1) % slides.length, automatic: true }),
      selection === "loaded" ? slideDuration : 1000,
    );
    return () => clearTimeout(timer);
  }, [selected, selection, playing]);

  function selectSlide(index: number) {
    if (media[index] === "failed") {
      setMedia((prev) => ({ ...prev, [index]: undefined }));
    }
    setRequest({ index, automatic: false });
  }

  return (
    <section
      className="showcase relative isolate col-start-1 row-start-1 overflow-hidden bg-card"
      aria-label={t("story.label")}
      aria-roledescription={t("story.carousel")}
      onPointerEnter={(event) => {
        if (event.pointerType !== "touch") setHover(true);
      }}
      onPointerLeave={() => setHover(false)}
      onFocus={(event) => setFocused(event.target.matches(":focus-visible"))}
      onBlur={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget)) setFocused(false);
      }}
    >
      <div className="showcase-nav">
        {slides.map(({ id }, index) => (
          <Button
            type="button"
            variant="ghost"
            key={id}
            aria-label={t(`story.${id}.title`)}
            aria-pressed={visible === index}
            className="group h-10 w-7 rounded-none p-0 text-white hover:bg-transparent focus-visible:ring-white"
            onClick={() => selectSlide(index)}
          >
            <span className="h-[3px] w-3/4 rounded-full bg-white/55 transition-[height,width,background-color] group-hover:bg-white/85 group-aria-pressed:h-[4px] group-aria-pressed:w-full group-aria-pressed:bg-white" />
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
      <p className="sr-only" aria-live={playing ? "off" : "polite"} aria-atomic="true">
        {t("story.slide", {
          title: t(`story.${slides[visible].id}.title`),
          position: visible + 1,
          total: slides.length,
        })}
      </p>
      {slides.map((slide, index) => {
        const { id, image } = slide;
        const current = visible === index;
        const mounted =
          media[index] === "loaded" ||
          (media[index] !== "failed" && (index === selected || current));
        const still = {
          src: image,
          alt: "",
          fetchPriority: index === 0 ? ("high" as const) : undefined,
          onLoad: () => setMedia((prev) => ({ ...prev, [index]: "loaded" })),
          onError: () => setMedia((prev) => ({ ...prev, [index]: "failed" })),
        };
        return (
          <figure
            key={id}
            data-slide={id}
            data-visible={current}
            aria-roledescription={t("story.slideType")}
            aria-label={t("story.slide", {
              title: t(`story.${id}.title`),
              position: index + 1,
              total: slides.length,
            })}
            aria-hidden={!current}
            inert={!current}
            className="showcase-frame absolute inset-0"
          >
            {mounted &&
              ("before" in slide ? (
                <ShowcaseComparison
                  still={still}
                  before={slide.before}
                  point={"point" in slide ? slide.point : undefined}
                  loadBefore={index !== 0 || media[index] === "loaded"}
                  ready={media[index] === "loaded"}
                  current={current}
                  playing={playing}
                  reduced={reduced}
                />
              ) : (
                <CdnImage {...still} className="showcase-still" />
              ))}
            {id === "tram" && current && !reduced && <Film playing={playing} poster={image} />}
            <figcaption className="showcase-caption">
              <p className="showcase-prompt">
                <span className="showcase-prompt-label">{t("story.prompt")}</span>
                {t(`story.${id}.prompt`)}
              </p>
              <p className="showcase-title">{t(`story.${id}.title`)}</p>
              <p className="showcase-description">{t(`story.${id}.caption`)}</p>
            </figcaption>
          </figure>
        );
      })}
    </section>
  );
}

export function LoginShowcase() {
  return useMatches("(min-width: 768px)") ? <DesktopShowcase /> : null;
}
