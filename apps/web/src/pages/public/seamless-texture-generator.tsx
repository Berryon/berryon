import { DownloadSimpleIcon, SparkleIcon, UploadSimpleIcon } from "@phosphor-icons/react";
import { useCallback, useEffect, useRef, useState } from "react";
import { type MetaFunction, useLocation } from "react-router";
import { CdnImage } from "@/components/common/cdn-image";
import { PublicFooter } from "@/components/layout/public-footer";
import { PublicHeader } from "@/components/layout/public-header";
import { RelatedTools, ToolPageFaq } from "@/components/public/tool-page-footer";
import { Button } from "@/components/ui/button";
import { getLocalizedCanonical, getPublicLocale } from "@/lib/public-locale";
import { createPublicPageMeta } from "@/lib/public-page-meta";
import { MarketingToolRunner } from "../../../marketing/components/marketing/MarketingToolRunner";
import { seamlessTexturePageCopy } from "../../../marketing/data/locales/seamless-texture-page";
import {
  getSeamlessTexturePrompt,
  getSeamlessTextureToolPage,
  type SeamlessTextureExampleId,
  seamlessTextureExamples,
  seamlessTextureShowsRepeat,
} from "../../../marketing/data/seamless-texture-generator";
import { getLocalizedPath, type MarketingLocale } from "../../../marketing/lib/i18n";
import {
  downloadBlob,
  type LoadedImageFile,
  loadImageFile,
} from "../../../marketing/lib/image-tools";
import { marketingAssets, marketingAssetUrl } from "../../../marketing/lib/marketing-assets";
import { createTileableTexture, normalizeTileSize } from "../../../marketing/lib/seamless-texture";

const TILE_SIZES = [512, 1024, 2048] as const;
const REPEAT_TILES = [
  "top-left",
  "top",
  "top-right",
  "left",
  "center",
  "right",
  "bottom-left",
  "bottom",
  "bottom-right",
] as const;
const AUTHORED_REPEAT_CELLS = [0, 1, 2, 3, 4, 5, 6, 7, 8] as const;

export const handle = { indexable: true };
export const meta: MetaFunction = (args) => {
  const page = getSeamlessTextureToolPage(getPublicLocale(args.location.pathname));
  return createPublicPageMeta({
    canonicalPath: page.route,
    description: page.seo.description,
    imagePath: seamlessTextureExamples[0].src,
    title: page.seo.title,
  })(args);
};

export default function SeamlessTextureGeneratorPage() {
  const { pathname } = useLocation();
  const locale = getPublicLocale(pathname);
  const copy = seamlessTexturePageCopy[locale];
  const toolPage = getSeamlessTextureToolPage(locale);
  const prompt = getSeamlessTexturePrompt(locale);
  const normalMapHref = getLocalizedPath("/normal-map-generator", locale);
  const jsonLd = [
    {
      "@context": "https://schema.org",
      "@type": "WebPage",
      name: copy.title,
      description: toolPage.description,
      url: getLocalizedCanonical(toolPage.route, pathname),
    },
    {
      "@context": "https://schema.org",
      "@type": "ImageGallery",
      name: copy.galleryTitle,
      description: copy.galleryFootnote,
      associatedMedia: seamlessTextureExamples.map((example) => {
        const asset = marketingAssets[example.src];
        const item = copy.items[example.id];
        return {
          "@type": "ImageObject",
          contentUrl: marketingAssetUrl(example.src),
          name: item.title,
          caption: `${item.body} ${copy.galleryFootnote}`,
          encodingFormat: asset?.contentType ?? "image/webp",
          width: asset?.width,
          height: asset?.height,
        };
      }),
    },
  ];
  const {
    error,
    outputUrl,
    processing,
    setFile,
    setGeneratedResult,
    sourceName,
    sourceUrl,
    tileSize,
    setTileSize,
    makeTile,
    download,
  } = useTileableTexture(copy);

  return (
    <div className="min-h-screen text-foreground">
      <PublicHeader />
      <main id="main-content" tabIndex={-1}>
        <script
          // biome-ignore lint/security/noDangerouslySetInnerHtml: static localized schema, no user input
          dangerouslySetInnerHTML={{
            __html: JSON.stringify(jsonLd).replaceAll("<", "\\u003c"),
          }}
          type="application/ld+json"
        />

        <section className="mx-auto max-w-6xl px-4 pt-8 md:px-6 md:pt-10">
          <div className="grid items-end gap-4 lg:grid-cols-[minmax(0,1.1fr)_minmax(0,0.9fr)] lg:gap-10">
            <div>
              <p className="text-sm text-muted-foreground">{copy.eyebrow}</p>
              <h1 className="mt-3 max-w-4xl text-balance font-serif text-4xl leading-tight md:text-5xl">
                {copy.title}
              </h1>
            </div>
            <p className="max-w-xl text-pretty leading-7 text-muted-foreground">{copy.body}</p>
          </div>
        </section>

        <section
          aria-labelledby="seamless-texture-gallery-title"
          className="mx-auto max-w-6xl px-4 pt-8 pb-12 md:px-6 md:pt-10"
          data-testid="seamless-texture-gallery"
          id="seamless-texture-gallery"
        >
          <p className="text-sm text-muted-foreground">{copy.galleryEyebrow}</p>
          <h2
            className="mt-2 text-balance font-serif text-2xl leading-tight md:text-3xl"
            id="seamless-texture-gallery-title"
          >
            {copy.galleryTitle}
          </h2>
          <p className="mt-3 max-w-3xl text-sm leading-6 text-muted-foreground">
            {copy.galleryBody}
          </p>
          <div className="mt-6 grid gap-8 md:grid-cols-2">
            {seamlessTextureExamples.map((example, index) => (
              <MaterialFigure
                id={example.id}
                key={example.id}
                locale={locale}
                onInspect={() => {
                  document.getElementById("texture-tile-check")?.scrollIntoView({
                    behavior: "smooth",
                    block: "start",
                  });
                  void setGeneratedResult(example.src, true);
                }}
                priority={index === 0}
                src={example.src}
              />
            ))}
          </div>
          <p className="mt-10 border-border border-t pt-6 text-muted-foreground text-xs leading-6">
            {copy.galleryFootnote}
          </p>
        </section>

        <section
          aria-labelledby="texture-try-title"
          className="mx-auto max-w-6xl px-4 pt-4 md:px-6"
        >
          <p className="text-sm text-muted-foreground">{copy.tryEyebrow}</p>
          <h2 className="mt-3 font-serif text-3xl leading-tight md:text-4xl" id="texture-try-title">
            {copy.tryTitle}
          </h2>
          <p className="mt-4 max-w-3xl text-pretty leading-7 text-muted-foreground">
            {copy.tryBody}
          </p>
          <div className="mt-6">
            <Button asChild>
              <a href="#marketing-tool-runner">{copy.tryCta}</a>
            </Button>
          </div>
        </section>

        <MarketingToolRunner
          key={locale}
          locale={locale}
          onPrimaryResultReady={setGeneratedResult}
          page={toolPage}
          prompts={[prompt]}
          showHeader={false}
        />

        <section className="mx-auto max-w-6xl px-4 py-12 md:px-6 md:py-16" id="texture-tile-check">
          <div className="grid gap-8 border-border border-t pt-10 lg:grid-cols-[0.72fr_1.28fr]">
            <div>
              <p className="font-semibold text-muted-foreground text-sm">{copy.localEyebrow}</p>
              <h2 className="mt-3 font-serif text-3xl">{copy.localTitle}</h2>
              <p className="mt-3 text-muted-foreground leading-7">{copy.localBody}</p>
              <label className="mt-6 inline-flex h-11 cursor-pointer items-center gap-2 rounded-full border border-border bg-background px-5 font-semibold text-sm">
                <UploadSimpleIcon className="size-4" />
                {sourceName ? copy.replace : copy.upload}
                <input
                  accept="image/png,image/jpeg,image/webp"
                  className="sr-only"
                  onChange={(event) => {
                    const file = event.currentTarget.files?.[0];
                    if (file) void setFile(file);
                    event.currentTarget.value = "";
                  }}
                  type="file"
                />
              </label>
              {sourceName ? (
                <p className="mt-3 text-muted-foreground text-sm">
                  {copy.source}: {sourceName}
                </p>
              ) : null}
              <fieldset className="mt-6">
                <legend className="font-medium text-sm">{copy.tileSize}</legend>
                <div className="mt-3 flex gap-2">
                  {TILE_SIZES.map((size) => (
                    <button
                      aria-pressed={tileSize === size}
                      className="rounded-full border border-border bg-background px-4 py-2 text-sm aria-pressed:bg-primary aria-pressed:text-primary-foreground"
                      key={size}
                      onClick={() => setTileSize(size)}
                      type="button"
                    >
                      {size}px
                    </button>
                  ))}
                </div>
              </fieldset>
              <button
                className="mt-6 inline-flex h-11 items-center gap-2 rounded-full bg-primary px-5 font-semibold text-primary-foreground text-sm disabled:opacity-50"
                disabled={!sourceUrl || processing}
                onClick={() => void makeTile()}
                type="button"
              >
                <SparkleIcon className="size-4" />
                {processing ? copy.making : copy.make}
              </button>
              {error ? <p className="mt-3 text-destructive text-sm">{error}</p> : null}
            </div>

            <div>
              <div
                className="grid grid-cols-3 overflow-hidden rounded-2xl border border-border bg-muted"
                data-testid="seamless-texture-repeat-preview"
              >
                {REPEAT_TILES.map((tile) => (
                  <div className="aspect-square" key={tile}>
                    {outputUrl ? (
                      <CdnImage alt="" className="h-full w-full object-cover" src={outputUrl} />
                    ) : null}
                  </div>
                ))}
              </div>
              <div className="mt-4 flex items-center justify-between gap-4">
                <p className="text-muted-foreground text-sm">{copy.repeat}</p>
                <button
                  className="inline-flex h-10 items-center gap-2 rounded-full border border-border bg-background px-4 font-semibold text-sm disabled:opacity-50"
                  disabled={!outputUrl}
                  onClick={download}
                  type="button"
                >
                  <DownloadSimpleIcon className="size-4" /> {copy.download}
                </button>
              </div>
            </div>
          </div>
        </section>

        <section
          aria-labelledby="texture-limits-title"
          className="mx-auto max-w-6xl px-4 py-8 md:px-6"
        >
          <p className="text-sm text-muted-foreground">{copy.limitsEyebrow}</p>
          <h2
            className="mt-3 font-serif text-3xl leading-tight md:text-4xl"
            id="texture-limits-title"
          >
            {copy.limitsTitle}
          </h2>
          <p className="mt-4 max-w-3xl leading-7 text-muted-foreground">{copy.limitsBody}</p>
          <dl className="mt-10 grid border-border/75 border-y sm:grid-cols-2 lg:grid-cols-4">
            {copy.facts.map((fact) => (
              <div
                className="border-border/75 border-b py-4 sm:px-4 lg:border-r lg:border-b-0"
                key={fact.label}
              >
                <dt className="text-[0.68rem] text-muted-foreground tracking-[0.14em]">
                  {fact.label}
                </dt>
                <dd className="mt-2 font-medium text-sm">{fact.title}</dd>
              </div>
            ))}
          </dl>
        </section>

        <section
          aria-labelledby="texture-provenance-title"
          className="mx-auto max-w-6xl px-4 py-16 md:px-6"
        >
          <p className="text-sm text-muted-foreground">{copy.provenanceEyebrow}</p>
          <h2
            className="mt-3 font-serif text-3xl leading-tight md:text-4xl"
            id="texture-provenance-title"
          >
            {copy.provenanceTitle}
          </h2>
          <p className="mt-4 max-w-3xl leading-7 text-muted-foreground">{copy.provenanceBody}</p>
          <div className="mt-8 max-w-xl border-border border-t pt-6">
            <h3 className="font-medium text-lg">{copy.normalMapTitle}</h3>
            <p className="mt-2 text-muted-foreground text-sm leading-6">{copy.normalMapBody}</p>
            <div className="mt-4">
              <Button asChild variant="secondary">
                <a href={normalMapHref}>{copy.normalMapCta}</a>
              </Button>
            </div>
          </div>
        </section>

        <ToolPageFaq collapsed locale={locale} page={toolPage} />
        <RelatedTools locale={locale} page={toolPage} />
      </main>
      <PublicFooter />
    </div>
  );
}

function MaterialFigure({
  id,
  locale,
  onInspect,
  priority,
  src,
}: {
  id: SeamlessTextureExampleId;
  locale: MarketingLocale;
  onInspect: () => void;
  priority: boolean;
  src: string;
}) {
  const copy = seamlessTexturePageCopy[locale];
  const item = copy.items[id];
  const asset = marketingAssets[src];
  const width = asset?.width ?? 800;
  const height = asset?.height ?? 800;
  const showRepeat = seamlessTextureShowsRepeat(id);

  return (
    <figure data-material={id}>
      <CdnImage
        alt={item.alt}
        className="aspect-square w-full rounded-xl object-cover"
        fetchPriority={priority ? "high" : "low"}
        height={height}
        loading={priority ? "eager" : "lazy"}
        src={src}
        width={width}
      />
      <figcaption className="mt-4">
        <p className="font-medium text-sm">{item.title}</p>
        <p className="mt-2 text-muted-foreground text-sm leading-6">{item.body}</p>
        {showRepeat ? (
          <div className="mt-4 w-full max-w-56" data-testid="seamless-texture-authored-repeat">
            <p className="text-muted-foreground text-xs leading-5">{copy.repeatLabel}</p>
            <div
              aria-hidden="true"
              className="mt-2 grid grid-cols-3 overflow-hidden rounded-md border border-border"
            >
              {AUTHORED_REPEAT_CELLS.map((cell) => (
                <CdnImage
                  alt=""
                  className="aspect-square w-full object-cover"
                  height={height}
                  key={cell}
                  loading="lazy"
                  src={src}
                  width={width}
                />
              ))}
            </div>
          </div>
        ) : null}
        <button
          className="mt-3 text-sm underline underline-offset-4"
          onClick={onInspect}
          type="button"
        >
          {copy.useExample}
        </button>
      </figcaption>
    </figure>
  );
}

function useTileableTexture(copy: (typeof seamlessTexturePageCopy)[MarketingLocale]) {
  const [source, setSource] = useState<LoadedImageFile | null>(null);
  const [sourceName, setSourceName] = useState("");
  const [tileSize, setTileSize] = useState(512);
  const [output, setOutput] = useState<{ blob: Blob; url: string } | null>(null);
  const [error, setError] = useState("");
  const [processing, setProcessing] = useState(false);
  const sourceRef = useRef<LoadedImageFile | null>(null);

  useEffect(() => {
    sourceRef.current = source;
    return () => {
      if (sourceRef.current?.objectUrl) URL.revokeObjectURL(sourceRef.current.objectUrl);
    };
  }, [source]);
  useEffect(() => {
    return () => {
      if (output) URL.revokeObjectURL(output.url);
    };
  }, [output]);

  const replaceSource = useCallback(
    async (file: File) => {
      setError("");
      if (
        !["image/png", "image/jpeg", "image/webp"].includes(file.type) ||
        file.size > 20 * 1024 * 1024
      ) {
        setError(copy.invalid);
        return null;
      }
      try {
        const loaded = await loadImageFile(file);
        setSource((current) => {
          if (current) URL.revokeObjectURL(current.objectUrl);
          return loaded;
        });
        setSourceName(file.name);
        setOutput((current) => {
          if (current) URL.revokeObjectURL(current.url);
          return null;
        });
        return loaded;
      } catch {
        setError(copy.readError);
        return null;
      }
    },
    [copy.invalid, copy.readError],
  );

  const createOutput = useCallback(
    async (loaded: LoadedImageFile) => {
      setProcessing(true);
      setError("");
      try {
        const blob = await createTileableTexture({ image: loaded.image, size: tileSize });
        const url = URL.createObjectURL(blob);
        setOutput((current) => {
          if (current) URL.revokeObjectURL(current.url);
          return { blob, url };
        });
      } catch {
        setError(copy.processError);
      } finally {
        setProcessing(false);
      }
    },
    [copy.processError, tileSize],
  );

  const setGeneratedResult = useCallback(
    async (url: string, makeTile = false) => {
      try {
        const response = await fetch(marketingAssetUrl(url));
        if (!response.ok) throw new Error("RESULT_FETCH_FAILED");
        const blob = await response.blob();
        const loaded = await replaceSource(
          new File([blob], "ai-seamless-texture.png", { type: blob.type }),
        );
        if (loaded && makeTile) await createOutput(loaded);
      } catch {
        setError(copy.resultError);
      }
    },
    [copy.resultError, createOutput, replaceSource],
  );

  const makeTile = useCallback(async () => {
    if (!source) return;
    await createOutput(source);
  }, [createOutput, source]);

  return {
    download: () => output && downloadBlob(output.blob, "seamless-texture-tile.png"),
    error,
    makeTile,
    outputUrl: output?.url ?? null,
    processing,
    setFile: replaceSource,
    setGeneratedResult,
    setTileSize: (size: number) => setTileSize(normalizeTileSize(size)),
    sourceName,
    sourceUrl: source?.objectUrl ?? null,
    tileSize,
  };
}
