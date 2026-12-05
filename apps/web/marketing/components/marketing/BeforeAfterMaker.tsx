import { ArrowsLeftRight, DownloadSimple, ImageIcon } from "@phosphor-icons/react";
import { useEffect, useRef, useState } from "react";
import { CdnImage } from "@/components/common/cdn-image";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import { loadCdnImage } from "@/lib/cdn-image";
import { type BeforeAfterCopy, beforeAfterAssets } from "../../data/locales/before-after";
import {
  type ComparisonSettings,
  drawComparison,
  getComparisonLayout,
} from "../../lib/before-after";
import {
  canvasToBlob,
  downloadBlob,
  type LoadedImageFile,
  loadImageFile,
} from "../../lib/image-tools";

type Pair = [LoadedImageFile | null, LoadedImageFile | null];

function releaseImage(image: LoadedImageFile | null) {
  if (image?.objectUrl.startsWith("blob:")) URL.revokeObjectURL(image.objectUrl);
}

export function BeforeAfterMaker({ copy }: { copy: BeforeAfterCopy }) {
  const [images, setImages] = useState<Pair>([null, null]);
  const currentImages = useRef<Pair>([null, null]);
  const request = useRef(0);
  const canvas = useRef<HTMLCanvasElement>(null);
  const [loading, setLoading] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [error, setError] = useState<"invalidFile" | "loadError" | "exportError" | null>(null);
  const [renderFailed, setRenderFailed] = useState(false);
  const [downloaded, setDownloaded] = useState(false);
  const [settings, setSettings] = useState<ComparisonSettings>({
    layout: "horizontal",
    ratio: "square",
    fit: "contain",
    showLabels: true,
    labels: [copy.before, copy.after],
  });
  const ready = Boolean(images[0] && images[1]);
  const busy = loading || exporting;
  const dimensions = getComparisonLayout(settings);

  useEffect(
    () => () => {
      request.current += 1;
      currentImages.current.forEach(releaseImage);
    },
    [],
  );

  useEffect(() => {
    if (!canvas.current) return;
    if (!images[0] || !images[1]) {
      canvas.current.width = 1;
      canvas.current.height = 1;
      setRenderFailed(false);
      return;
    }
    try {
      drawComparison(canvas.current, [images[0].image, images[1].image], settings);
      setRenderFailed(false);
    } catch {
      setRenderFailed(true);
    }
    setDownloaded(false);
  }, [images, settings]);

  function replaceImages(next: Pair) {
    for (const image of currentImages.current) {
      if (!next.includes(image)) releaseImage(image);
    }
    currentImages.current = next;
    setImages(next);
    setDownloaded(false);
  }

  async function choosePhoto(file: File | undefined, index: number) {
    if (!file) return;
    const id = ++request.current;
    setError(null);
    setDownloaded(false);
    if (
      !["image/jpeg", "image/png", "image/webp"].includes(file.type) ||
      file.size > 20 * 1024 * 1024
    ) {
      setLoading(false);
      setError("invalidFile");
      return;
    }
    setLoading(true);
    let loaded: LoadedImageFile | null = null;
    try {
      loaded = await loadImageFile(file);
      if (id !== request.current) {
        releaseImage(loaded);
        return;
      }
      if (!loaded.width || !loaded.height || loaded.width * loaded.height > 40_000_000) {
        releaseImage(loaded);
        throw new Error("IMAGE_TOO_LARGE");
      }
      const next: Pair = [...currentImages.current];
      next[index] = loaded;
      replaceImages(next);
    } catch {
      if (id === request.current) setError("loadError");
    } finally {
      if (id === request.current) setLoading(false);
    }
  }

  async function tryExample() {
    const id = ++request.current;
    setLoading(true);
    setError(null);
    try {
      const pair = await Promise.all(
        Object.values(beforeAfterAssets).map(async (src) => {
          const image = loadCdnImage(src);
          await image.decode();
          return {
            image,
            objectUrl: image.src,
            width: image.naturalWidth,
            height: image.naturalHeight,
          };
        }),
      );
      if (id === request.current) replaceImages([pair[0], pair[1]]);
    } catch {
      if (id === request.current) setError("loadError");
    } finally {
      if (id === request.current) setLoading(false);
    }
  }

  async function download(format: "image/png" | "image/jpeg") {
    if (!images[0] || !images[1] || busy || renderFailed) return;
    const id = request.current;
    setExporting(true);
    setError(null);
    try {
      const output = document.createElement("canvas");
      drawComparison(output, [images[0].image, images[1].image], settings);
      const blob = await canvasToBlob(output, format);
      if (id !== request.current) return;
      downloadBlob(blob, `before-after.${format === "image/png" ? "png" : "jpg"}`);
      setDownloaded(true);
    } catch {
      setError("exportError");
    } finally {
      setExporting(false);
    }
  }

  return (
    <section
      id="maker"
      aria-labelledby="maker-title"
      className="public-tool-workbench scroll-mt-40 border-y border-border py-12 md:scroll-mt-24"
    >
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h2 id="maker-title" className="font-serif text-3xl md:text-4xl">
            {copy.editorTitle}
          </h2>
          <p className="mt-3 text-sm text-muted-foreground">{copy.editorBody}</p>
        </div>
        <Button variant="outline" disabled={busy} onClick={tryExample}>
          {copy.tryExample}
        </Button>
      </div>
      <div className="public-tool-grid mt-8 items-start">
        <fieldset disabled={busy} className="min-w-0 space-y-5">
          <div className="grid grid-cols-2 gap-3">
            {images.map((image, index) => (
              <div key={index === 0 ? "before" : "after"} className="min-w-0">
                <p className="mb-2 text-sm font-medium">{index === 0 ? copy.before : copy.after}</p>
                <label className="public-tool-reference relative flex aspect-square cursor-pointer items-center justify-center overflow-hidden rounded-xl border border-dashed border-border bg-muted/40 focus-within:ring-2 focus-within:ring-ring">
                  {image ? (
                    <CdnImage
                      src={image.objectUrl}
                      alt={index === 0 ? copy.before : copy.after}
                      className="h-full w-full object-contain"
                      width={image.width}
                      height={image.height}
                    />
                  ) : (
                    <ImageIcon aria-hidden className="size-8 text-muted-foreground" />
                  )}
                  <span className="absolute inset-x-0 bottom-0 bg-background/90 p-2 text-center text-xs font-medium">
                    {image ? copy.replace : copy.upload}
                  </span>
                  <input
                    type="file"
                    aria-label={`${copy.upload} — ${index === 0 ? copy.before : copy.after}`}
                    accept="image/jpeg,image/png,image/webp"
                    className="absolute inset-0 h-full w-full cursor-pointer opacity-0"
                    data-testid={`comparison-file-${index}`}
                    onChange={(event) => {
                      const file = event.target.files?.[0];
                      event.target.value = "";
                      void choosePhoto(file, index);
                    }}
                  />
                </label>
              </div>
            ))}
          </div>
          <p className="text-xs text-muted-foreground">{copy.fileHint}</p>
          <div className="flex flex-wrap gap-2">
            <Button
              size="sm"
              variant="outline"
              disabled={!ready}
              onClick={() => replaceImages([images[1], images[0]])}
            >
              <ArrowsLeftRight aria-hidden />
              {copy.swap}
            </Button>
            <Button
              size="sm"
              variant="ghost"
              disabled={!images.some(Boolean)}
              onClick={() => {
                request.current += 1;
                replaceImages([null, null]);
                setError(null);
              }}
            >
              {copy.clear}
            </Button>
          </div>
          <div className="space-y-2">
            <Label htmlFor="comparison-layout">{copy.layout}</Label>
            <Select
              value={settings.layout}
              onValueChange={(layout: ComparisonSettings["layout"]) =>
                setSettings({ ...settings, layout })
              }
              disabled={busy}
            >
              <SelectTrigger id="comparison-layout" className="bg-background">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="horizontal">{copy.horizontal}</SelectItem>
                <SelectItem value="vertical">{copy.vertical}</SelectItem>
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-2">
            <Label htmlFor="comparison-shape">{copy.shape}</Label>
            <Select
              value={settings.ratio}
              onValueChange={(ratio: ComparisonSettings["ratio"]) =>
                setSettings({ ...settings, ratio })
              }
              disabled={busy}
            >
              <SelectTrigger id="comparison-shape" className="bg-background">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="square">{copy.square}</SelectItem>
                <SelectItem value="landscape">{copy.landscape}</SelectItem>
                <SelectItem value="portrait">{copy.portrait}</SelectItem>
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-2">
            <Label htmlFor="comparison-fit">{copy.fit}</Label>
            <Select
              value={settings.fit}
              onValueChange={(fit: ComparisonSettings["fit"]) => setSettings({ ...settings, fit })}
              disabled={busy}
            >
              <SelectTrigger id="comparison-fit" className="bg-background">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="contain">{copy.contain}</SelectItem>
                <SelectItem value="cover">{copy.cover}</SelectItem>
              </SelectContent>
            </Select>
          </div>
          <div className="flex items-center justify-between gap-3">
            <Label htmlFor="comparison-labels">{copy.labels}</Label>
            <Switch
              id="comparison-labels"
              checked={settings.showLabels}
              disabled={busy}
              onCheckedChange={(showLabels) => setSettings({ ...settings, showLabels })}
            />
          </div>
          {settings.showLabels && (
            <div className="grid grid-cols-2 gap-3">
              {settings.labels.map((label, index) => (
                <div className="space-y-2" key={index === 0 ? "before" : "after"}>
                  <Label className="text-xs" htmlFor={`comparison-label-${index}`}>
                    {index === 0 ? copy.beforeLabel : copy.afterLabel}
                  </Label>
                  <Input
                    id={`comparison-label-${index}`}
                    className="bg-background"
                    maxLength={40}
                    value={label}
                    onChange={(event) => {
                      const labels: [string, string] = [...settings.labels];
                      labels[index] = event.target.value;
                      setSettings({ ...settings, labels });
                    }}
                  />
                </div>
              ))}
            </div>
          )}
        </fieldset>
        <div className="min-w-0 lg:sticky lg:top-24">
          <div className="mb-3 flex items-center justify-between gap-3 text-sm">
            <h3 className="font-medium">{copy.preview}</h3>
            {ready && (
              <span className="text-xs text-muted-foreground">
                {dimensions.width} × {dimensions.height} px
              </span>
            )}
          </div>
          <div
            className="public-tool-preview flex items-center justify-center overflow-hidden rounded-xl border border-border bg-muted/40 p-3 md:p-5"
            aria-busy={loading}
          >
            <canvas
              ref={canvas}
              hidden={!ready || renderFailed}
              aria-label={copy.preview}
              className="public-tool-media shadow-sm"
              style={{ aspectRatio: `${dimensions.width} / ${dimensions.height}` }}
            />
            {!ready && (
              <p className="p-8 text-center text-sm text-muted-foreground">{copy.empty}</p>
            )}
          </div>
          <p className="mt-3 text-xs leading-5 text-muted-foreground">{copy.outputNote}</p>
          <div className="mt-5 flex flex-wrap gap-3">
            <Button disabled={!ready || busy || renderFailed} onClick={() => download("image/png")}>
              <DownloadSimple aria-hidden />
              {copy.download} PNG
            </Button>
            <Button
              variant="outline"
              disabled={!ready || busy || renderFailed}
              onClick={() => download("image/jpeg")}
            >
              {copy.download} JPG
            </Button>
          </div>
          <div
            role="status"
            aria-live="polite"
            className="mt-3 min-h-5 text-sm text-muted-foreground"
          >
            {loading && copy.processing}
            {exporting && copy.exporting}
            {!busy && !ready && copy.missing}
            {!busy && downloaded && copy.downloaded}
          </div>
          {(error || renderFailed) && (
            <p role="alert" className="mt-2 text-sm text-destructive">
              {copy[error ?? "exportError"]}
            </p>
          )}
          <p className="mt-5 border-t border-border pt-4 text-xs leading-6 text-muted-foreground">
            {copy.privacy}
          </p>
        </div>
      </div>
    </section>
  );
}
