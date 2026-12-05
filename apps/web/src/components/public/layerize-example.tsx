import { OptimizedCdnImage } from "@/components/common/optimized-cdn-image";
import { buildCdnImageUrl, CDN_IMAGE_TRANSFORM_PRESETS } from "@/lib/cdn-transform";
import { marketingAssetUrl } from "../../../marketing/lib/marketing-assets";
import layerizeManifest from "../../../public/seedream-layerize/examples/manifest.json";

export type LayerizeExample = (typeof layerizeManifest)[number];

export type LayerizeCardLabels = {
  background: string;
  finalHeading: string;
  finalLayers: string;
  moreLayers: string;
  original: string;
  separateLayers: string;
  source: string;
};

const defaultCardLabels: LayerizeCardLabels = {
  background: "Reconstructed background",
  finalHeading: "FINAL LAYERS",
  finalLayers: "final layers",
  moreLayers: "more layers",
  original: "ORIGINAL IMAGE",
  separateLayers: "separate layers",
  source: "Source:",
};

function getSourceSrcSet(example: LayerizeExample) {
  const sourceUrl = marketingAssetUrl(example.source);
  return [
    ...(["previewCard", "preview"] as const)
      .filter((preset) => CDN_IMAGE_TRANSFORM_PRESETS[preset].width < example.sourceWidth)
      .map(
        (preset) =>
          `${buildCdnImageUrl(sourceUrl, { preset })} ${CDN_IMAGE_TRANSFORM_PRESETS[preset].width}w`,
      ),
    `${sourceUrl} ${example.sourceWidth}w`,
  ].join(", ");
}

export function LayerizeExampleCard({
  eager = false,
  example,
  labels = defaultCardLabels,
}: {
  eager?: boolean;
  example: LayerizeExample;
  labels?: LayerizeCardLabels;
}) {
  const background = example.layers[0];
  const visibleLayers = example.layers.slice(1, 8);
  const hiddenCount = Math.max(0, example.layers.length - 1 - visibleLayers.length);
  if (!background) return null;

  return (
    <article
      className="overflow-hidden rounded-3xl border border-border bg-card"
      data-testid="layer-exploder"
    >
      <header className="flex flex-wrap items-end justify-between gap-4 px-5 py-5 sm:px-6">
        <div>
          <p className="text-[13px] text-muted-foreground">{example.category}</p>
          <h3 className="mt-1 font-serif text-2xl tracking-[-0.03em] sm:text-3xl">
            {example.title}
          </h3>
        </div>
        <p className="flex items-center gap-2 font-medium text-muted-foreground text-sm">
          <span className="grid h-7 w-7 place-items-center rounded-full bg-primary font-bold text-primary-foreground text-xs">
            {example.layerCount}
          </span>
          {labels.finalLayers}
        </p>
      </header>

      <div className="grid items-center gap-7 bg-muted px-5 py-6 lg:grid-cols-[minmax(0,0.92fr)_5.5rem_minmax(0,1.08fr)] lg:gap-5">
        <figure className="min-w-0">
          <figcaption className="mb-3 text-[12px] text-muted-foreground tracking-[0.08em]">
            {labels.original}
          </figcaption>
          <div
            className="overflow-hidden rounded-2xl border border-border bg-card"
            style={{ aspectRatio: `${example.sourceWidth} / ${example.sourceHeight}` }}
          >
            <OptimizedCdnImage
              preset="previewCard"
              alt={`${example.title} before AI layer separation`}
              className="h-full w-full object-cover"
              decoding="async"
              height={example.sourceHeight}
              loading={eager ? "eager" : "lazy"}
              src={example.source}
              srcSet={getSourceSrcSet(example)}
              sizes="(min-width: 1024px) 560px, calc(100vw - 72px)"
              width={example.sourceWidth}
            />
          </div>
          <p className="mt-2 text-[12px] text-muted-foreground">
            {labels.source}{" "}
            <a
              className="underline decoration-border underline-offset-4"
              href={example.sourcePage}
              rel="noreferrer"
              target="_blank"
            >
              {example.sourceCredit} · {example.sourceLicense} ↗
            </a>
          </p>
        </figure>

        <div className="mx-auto text-center text-muted-foreground">
          <p className="font-serif text-4xl">→</p>
          <p className="mt-2 font-serif text-2xl">{example.layerCount}</p>
          <p className="mt-1 text-[12px] uppercase tracking-[0.08em]">{labels.separateLayers}</p>
        </div>

        <section className="min-w-0" aria-label={`${example.layerCount} final separated layers`}>
          <p className="mb-3 text-[12px] text-muted-foreground tracking-[0.08em]">
            {labels.finalHeading}
          </p>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            {visibleLayers.map((layer, index) => (
              <figure className="group min-w-0" key={layer.src}>
                <div className="layerize-checker relative aspect-square overflow-hidden rounded-xl border border-border shadow-sm">
                  <span className="absolute top-2 left-2 z-10 rounded-full bg-primary px-2 py-0.5 font-bold text-[0.62rem] text-primary-foreground">
                    {String(index + 1).padStart(2, "0")}
                  </span>
                  <OptimizedCdnImage
                    preset="previewCard"
                    alt={`${layer.name}, isolated transparent layer`}
                    className="h-full w-full object-contain p-3 transition duration-500 group-hover:scale-105"
                    decoding="async"
                    height={layer.height}
                    loading="lazy"
                    src={layer.src}
                    title={layer.description}
                    width={layer.width}
                  />
                </div>
                <figcaption className="mt-2 truncate text-center font-medium text-[12px] text-muted-foreground">
                  {layer.name}
                </figcaption>
              </figure>
            ))}
            {hiddenCount > 0 ? (
              <div className="flex aspect-square items-center justify-center rounded-xl border border-border bg-card text-center">
                <div>
                  <p className="font-serif text-3xl">+{hiddenCount}</p>
                  <p className="mt-1 text-[12px] text-muted-foreground">{labels.moreLayers}</p>
                </div>
              </div>
            ) : null}
          </div>
          <figure className="mt-5">
            <div
              className="relative overflow-hidden rounded-2xl border border-border bg-card"
              style={{ aspectRatio: `${example.outputWidth} / ${example.outputHeight}` }}
            >
              <span className="absolute top-3 left-3 z-10 rounded-full bg-primary px-2.5 py-1 font-bold text-[0.62rem] text-primary-foreground">
                {String(example.layerCount).padStart(2, "0")}
              </span>
              <OptimizedCdnImage
                preset="preview"
                alt={`Reconstructed background layer for ${example.title.toLowerCase()}`}
                className="h-full w-full object-cover"
                decoding="async"
                height={background.height}
                loading="lazy"
                src={background.src}
                width={background.width}
              />
            </div>
            <figcaption className="mt-2 text-center font-medium text-[12px] text-muted-foreground">
              {labels.background}
            </figcaption>
          </figure>
        </section>
      </div>
    </article>
  );
}

export function LayerizeProofStrip({
  example,
  labels,
}: {
  example: LayerizeExample;
  labels: {
    background: string;
    layers: string;
    source: string;
  };
}) {
  const background = example.layers[0];
  const foreground = example.layers.slice(1, 5);
  if (!background) return null;

  return (
    <figure
      className="mt-8 overflow-hidden rounded-3xl border border-border bg-card md:mt-10"
      data-testid="layerize-hero-proof"
    >
      <div className="grid items-center gap-4 bg-muted p-4 sm:p-5 lg:grid-cols-[13.5rem_auto_minmax(0,1fr)] lg:gap-5">
        <div className="min-w-0">
          <p className="mb-2 text-[12px] text-muted-foreground tracking-[0.08em]">
            {labels.source}
          </p>
          <div className="aspect-square overflow-hidden rounded-2xl border border-border bg-card">
            <OptimizedCdnImage
              preset="previewCard"
              alt={`${example.title} before AI layer separation`}
              className="h-full w-full object-cover"
              decoding="async"
              fetchPriority="high"
              height={example.sourceHeight}
              loading="eager"
              src={example.source}
              srcSet={getSourceSrcSet(example)}
              sizes="(min-width: 1024px) 216px, calc(100vw - 64px)"
              width={example.sourceWidth}
            />
          </div>
        </div>
        <div className="mx-auto text-center text-muted-foreground">
          <p className="font-serif text-3xl">→</p>
          <p className="mt-1 font-serif text-xl">{example.layerCount}</p>
        </div>
        <div className="min-w-0">
          <p className="mb-2 text-[12px] text-muted-foreground tracking-[0.08em]">
            {labels.layers}
          </p>
          <div className="grid grid-cols-4 gap-2">
            {foreground.map((layer, index) => (
              <div
                className="layerize-checker relative aspect-square overflow-hidden rounded-xl border border-border"
                key={layer.src}
              >
                <span className="absolute top-1.5 left-1.5 z-10 rounded-full bg-primary px-1.5 py-0.5 font-bold text-[0.62rem] text-primary-foreground">
                  {String(index + 1).padStart(2, "0")}
                </span>
                <OptimizedCdnImage
                  preset="previewCard"
                  alt={`${layer.name}, isolated transparent layer`}
                  className="h-full w-full object-contain p-2"
                  decoding="async"
                  height={layer.height}
                  loading="eager"
                  src={layer.src}
                  width={layer.width}
                />
              </div>
            ))}
          </div>
          <div className="mt-2 overflow-hidden rounded-xl border border-border bg-card">
            <OptimizedCdnImage
              preset="preview"
              alt={`Reconstructed background layer for ${example.title}`}
              className="h-16 w-full object-cover sm:h-20"
              decoding="async"
              height={background.height}
              loading="eager"
              src={background.src}
              width={background.width}
            />
          </div>
          <p className="mt-2 text-[12px] text-muted-foreground">{labels.background}</p>
        </div>
      </div>
    </figure>
  );
}

export { layerizeManifest };
