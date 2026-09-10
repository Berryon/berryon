import Autoplay from "embla-carousel-autoplay";
import { useReducedMotion } from "framer-motion";
import { useEffect, useMemo, useState } from "react";
import { CdnImage } from "@/components/common/cdn-image";
import {
  Carousel,
  type CarouselApi,
  CarouselContent,
  CarouselItem,
  CarouselNext,
  CarouselPrevious,
} from "@/components/ui/carousel";
import { ACTIVE_RELEASE_CAMPAIGN } from "@/lib/release-campaign";
import { cn } from "@/lib/utils";
import { gpt25Asset } from "../../../marketing/data/gpt-image-25";

interface ReleaseCampaignCarouselProps {
  sketchLabel: string;
  photoLabel: string;
  drawLabel: string;
  modelLabel: string;
  entryImageAlt: string;
  entryLabel: string;
  goToSlideLabel: (slideNumber: number) => string;
  label: string;
  nextLabel: string;
  previousLabel: string;
}

export function ReleaseCampaignCarousel({
  sketchLabel,
  photoLabel,
  drawLabel,
  modelLabel,
  entryImageAlt,
  entryLabel,
  goToSlideLabel,
  label,
  nextLabel,
  previousLabel,
}: ReleaseCampaignCarouselProps) {
  const shouldReduceMotion = useReducedMotion();
  const [api, setApi] = useState<CarouselApi>();
  const [currentSlide, setCurrentSlide] = useState(0);
  const autoplay = useMemo(
    () =>
      Autoplay({
        delay: 5000,
        playOnInit: !shouldReduceMotion,
        stopOnFocusIn: true,
        stopOnInteraction: false,
        stopOnLastSnap: true,
        stopOnMouseEnter: true,
      }),
    [shouldReduceMotion],
  );

  useEffect(() => {
    if (!api) return;

    const updateCurrentSlide = () => setCurrentSlide(api.selectedScrollSnap());
    updateCurrentSlide();
    api.on("select", updateCurrentSlide);
    return () => {
      api.off("select", updateCurrentSlide);
    };
  }, [api]);

  return (
    <Carousel
      setApi={setApi}
      plugins={[autoplay]}
      opts={{ align: "start", loop: false }}
      aria-label={label}
      className="overflow-hidden bg-muted"
    >
      <CarouselContent>
        <CarouselItem>
          <div className="grid gap-3 bg-background p-4 pb-12 sm:grid-cols-[1.5fr_1fr] sm:p-6 sm:pb-12">
            {[
              { src: ACTIVE_RELEASE_CAMPAIGN.heroSrc, title: sketchLabel },
              { src: ACTIVE_RELEASE_CAMPAIGN.entrySrc, title: photoLabel },
            ].map((item, index) => (
              <figure className="relative min-w-0" key={item.src}>
                <figcaption className="mb-2 text-xs font-medium text-foreground">
                  {item.title}
                </figcaption>
                <div className="relative overflow-hidden rounded-xl border border-border">
                  <CdnImage
                    src={item.src}
                    alt={item.title}
                    className="h-44 w-full object-contain sm:h-72"
                  />
                  <svg
                    aria-hidden="true"
                    viewBox="0 0 300 200"
                    preserveAspectRatio="none"
                    className="pointer-events-none absolute inset-0 h-full w-full text-primary"
                    fill="none"
                  >
                    <path
                      d={
                        index === 0
                          ? "M143 103 Q160 78 180 96 M171 85 L181 96 L168 99"
                          : "M25 147 Q45 114 102 128 M88 116 L103 128 L87 134"
                      }
                      stroke="currentColor"
                      strokeWidth="3"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    />
                  </svg>
                </div>
                <p className="mt-2 text-xs italic text-muted-foreground">
                  {index === 0 ? modelLabel : drawLabel}
                </p>
              </figure>
            ))}
          </div>
        </CarouselItem>
        <CarouselItem>
          <div className="grid min-h-full grid-cols-2 items-center gap-4 bg-background p-6 pb-12">
            <CdnImage
              src={gpt25Asset("night-market")}
              alt={entryImageAlt}
              className="h-64 w-full rounded-xl object-contain sm:h-72"
            />
            <div className="pr-4">
              <p className="text-xs font-medium text-muted-foreground">{entryLabel}</p>
              <h3 className="mt-3 text-xl font-semibold sm:text-3xl">GPT Image 2.5</h3>
              <svg
                viewBox="0 0 250 20"
                className="my-3 w-full text-primary"
                fill="none"
                aria-hidden="true"
              >
                <path
                  d="M4 12 Q118 2 244 9 M17 17 Q123 8 232 15"
                  stroke="currentColor"
                  strokeWidth="3"
                  strokeLinecap="round"
                />
              </svg>
              <p className="text-sm text-muted-foreground">{modelLabel}</p>
            </div>
          </div>
        </CarouselItem>
      </CarouselContent>

      <CarouselPrevious
        aria-label={previousLabel}
        className="h-9 w-9 border border-white/15 bg-black/60 text-white shadow-md backdrop-blur-md hover:bg-black/75 hover:text-white disabled:opacity-0"
      />
      <CarouselNext
        aria-label={nextLabel}
        className="h-9 w-9 border border-white/15 bg-black/60 text-white shadow-md backdrop-blur-md hover:bg-black/75 hover:text-white disabled:opacity-0"
      />

      <div className="absolute bottom-4 left-1/2 flex -translate-x-1/2 gap-1.5 rounded-full border border-white/10 bg-black/55 px-2 py-1.5 backdrop-blur-md">
        {[0, 1].map((slideIndex) => (
          <button
            key={slideIndex}
            type="button"
            aria-label={goToSlideLabel(slideIndex + 1)}
            aria-current={currentSlide === slideIndex ? "true" : undefined}
            className={cn(
              "h-1.5 rounded-full transition-[width,background-color] duration-300",
              currentSlide === slideIndex ? "w-5 bg-white" : "w-1.5 bg-white/45 hover:bg-white/70",
            )}
            onClick={() => api?.scrollTo(slideIndex)}
          />
        ))}
      </div>

      <div
        className="pointer-events-none absolute inset-x-0 bottom-0 h-16 bg-linear-to-t from-background to-transparent"
        aria-hidden="true"
      />
    </Carousel>
  );
}
