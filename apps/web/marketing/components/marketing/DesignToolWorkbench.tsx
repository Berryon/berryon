import { DownloadSimpleIcon, ImageSquareIcon, UploadSimpleIcon } from "@phosphor-icons/react";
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
import { Textarea } from "@/components/ui/textarea";
import { loadCdnImage } from "@/lib/cdn-image";
import { type DesignToolPage, designToolCopy } from "../../data/design-tools";
import {
  type BrowserImageInput,
  loadBrowserImageFiles,
  revokeBrowserImageInput,
} from "../../lib/browser-image-tools";
import {
  type DesignToolOptions,
  designToolDefaults,
  renderDesignTool,
} from "../../lib/design-tools";
import type { MarketingLocale } from "../../lib/i18n";
import { downloadBlob } from "../../lib/image-tools";
import { trackMarketingToolEvent } from "../../lib/marketing-analytics";

type Output = { blob: Blob; url: string; text?: string };

export function DesignToolWorkbench({
  page,
  locale,
}: {
  page: DesignToolPage;
  locale: MarketingLocale;
}) {
  const copy = designToolCopy[locale];
  const ui = copy.ui;
  const inputRef = useRef<HTMLInputElement>(null);
  const loadVersion = useRef(0);
  const renderVersion = useRef(0);
  const [options, setOptions] = useState<DesignToolOptions>(designToolDefaults[page.kind]);
  const [image, setImage] = useState<HTMLImageElement | null>(null);
  const [input, setInput] = useState<BrowserImageInput | null>(null);
  const [source, setSource] = useState<string | null>(null);
  const [output, setOutput] = useState<Output | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const track = (event: string, source?: string) =>
    trackMarketingToolEvent(event, { toolSlug: page.route.slice(1), locale, source });

  useEffect(
    () => () => {
      loadVersion.current += 1;
      renderVersion.current += 1;
    },
    [],
  );
  useEffect(
    () => () => {
      if (input) revokeBrowserImageInput(input);
    },
    [input],
  );
  useEffect(
    () => () => {
      if (output) URL.revokeObjectURL(output.url);
    },
    [output],
  );

  useEffect(() => {
    if (!image) return;
    let cancelled = false;
    const version = ++renderVersion.current;
    setBusy(true);
    setError("");
    const timer = window.setTimeout(() => {
      try {
        const rendered = renderDesignTool(image, options);
        rendered.canvas.toBlob((blob) => {
          if (cancelled || version !== renderVersion.current) return;
          if (!blob) {
            setOutput(null);
            setError(ui.renderError);
            setBusy(false);
            return;
          }
          setOutput({ blob, url: URL.createObjectURL(blob), text: rendered.text });
          setBusy(false);
          trackMarketingToolEvent("marketing_tool_result_ready", {
            toolSlug: page.route.slice(1),
            locale,
            source: "local_render",
          });
        }, "image/png");
      } catch (caught) {
        if (cancelled) return;
        setOutput(null);
        setError(
          caught instanceof Error && caught.message === "TEXT_TOO_LONG"
            ? ui.longText
            : ui.renderError,
        );
        setBusy(false);
      }
    }, 60);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [image, options, ui.longText, ui.renderError, page.route, locale]);

  async function handleFile(file: File | undefined) {
    if (!file) return;
    const version = ++loadVersion.current;
    renderVersion.current += 1;
    setBusy(true);
    setError("");
    setOutput(null);
    setImage(null);
    setSource(null);
    setInput(null);
    try {
      const loaded = await loadBrowserImageFiles([file]);
      const next = loaded[0];
      if (!next) throw new Error("IMAGE_LOAD_FAILED");
      if (version !== loadVersion.current) {
        revokeBrowserImageInput(next);
        return;
      }
      setInput(next);
      setImage(next.image);
      setSource(next.objectUrl);
      track("marketing_tool_upload", "local_file");
    } catch {
      if (version === loadVersion.current) {
        setError(ui.loadError);
        setBusy(false);
      }
    }
  }

  function handleExample() {
    const version = ++loadVersion.current;
    renderVersion.current += 1;
    setBusy(true);
    setError("");
    setOutput(null);
    setImage(null);
    setSource(null);
    setInput(null);
    const next = loadCdnImage(page.source);
    const onLoaded = () => {
      if (version !== loadVersion.current) return;
      next.onload = null;
      setInput(null);
      setImage(next);
      setSource(page.source);
      track("marketing_tool_example_select", "example");
    };
    next.onload = onLoaded;
    next.onerror = () => {
      if (version === loadVersion.current) {
        setError(ui.loadError);
        setBusy(false);
      }
    };
    if (next.complete && next.naturalWidth > 0) onLoaded();
  }

  function setOption<K extends keyof DesignToolOptions>(key: K, value: DesignToolOptions[K]) {
    renderVersion.current += 1;
    setOptions((current) => ({ ...current, [key]: value }));
  }

  function renderPreview() {
    if (output) {
      return (
        <img
          alt={copy.pages[page.kind].imageAlt}
          className="public-tool-media shadow-lg"
          src={output.url}
        />
      );
    }
    if (source?.startsWith("blob:")) {
      return <img alt={ui.before} className="public-tool-media" src={source} />;
    }
    if (source) {
      return <CdnImage alt={ui.before} className="public-tool-media" src={source} />;
    }
    return <p className="max-w-xs px-6 text-center text-sm text-muted-foreground">{ui.noImage}</p>;
  }

  let previewStatus = ui.before;
  if (output) previewStatus = ui.after;
  if (busy) previewStatus = ui.rendering;

  function downloadPng() {
    if (!output) return;
    downloadBlob(output.blob, `berryon-${page.route.slice(1)}.png`);
    track("marketing_tool_download", "png");
  }

  function downloadText() {
    if (!output?.text) return;
    downloadBlob(
      new Blob([output.text], { type: "text/plain;charset=utf-8" }),
      "berryon-ascii-art.txt",
    );
    track("marketing_tool_download", "txt");
  }

  return (
    <section className="public-tool-workbench" id="create">
      <div className="public-tool-grid">
        <div className="space-y-7 rounded-2xl border border-border bg-card p-5 md:p-7">
          <div>
            <h2 className="text-2xl font-semibold">{ui.settings}</h2>
            <p className="mt-2 text-sm text-muted-foreground">{ui.localNote}</p>
          </div>
          <div className="flex flex-wrap gap-2">
            <Button
              id="design-tool-example"
              onClick={handleExample}
              type="button"
              variant="outline"
            >
              <ImageSquareIcon />
              {copy.pages[page.kind].example}
            </Button>
            <Button onClick={() => inputRef.current?.click()} type="button" variant="outline">
              <UploadSimpleIcon />
              {ui.uploadButton}
            </Button>
            <input
              ref={inputRef}
              accept="image/png,image/jpeg,image/webp,image/avif,image/gif"
              className="sr-only"
              onChange={(event) => {
                void handleFile(event.target.files?.[0]);
                event.target.value = "";
              }}
              type="file"
            />
          </div>
          <p className="text-xs text-muted-foreground">{ui.dropHint}</p>
          {page.kind === "ascii" ? (
            <div className="space-y-2">
              <Label htmlFor="density">
                {ui.density}: {options.density}
              </Label>
              <Input
                id="density"
                max={100}
                min={0}
                onChange={(event) => setOption("density", Number(event.target.value))}
                type="number"
                value={options.density}
              />
            </div>
          ) : null}
          {page.kind === "dither" ? (
            <div className="space-y-2">
              <Label htmlFor="texture-detail">
                {ui.texture}: {options.density}
              </Label>
              <Input
                id="texture-detail"
                max={100}
                min={0}
                onChange={(event) => setOption("density", Number(event.target.value))}
                type="number"
                value={options.density}
              />
            </div>
          ) : null}
          {page.kind === "ascii" || page.kind === "dither" ? (
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-2">
                <Label>{ui.palette}</Label>
                <Select
                  onValueChange={(value) =>
                    setOption("palette", value as DesignToolOptions["palette"])
                  }
                  value={options.palette}
                >
                  <SelectTrigger aria-label={ui.palette}>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="ink">{ui.ink}</SelectItem>
                    <SelectItem value="amber">{ui.amber}</SelectItem>
                    <SelectItem value="terminal">{ui.terminal}</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              {page.kind === "dither" ? (
                <div className="space-y-2">
                  <Label>{ui.method}</Label>
                  <Select
                    onValueChange={(value) =>
                      setOption("ditherMode", value as DesignToolOptions["ditherMode"])
                    }
                    value={options.ditherMode}
                  >
                    <SelectTrigger aria-label={ui.method}>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="ordered">{ui.ordered}</SelectItem>
                      <SelectItem value="floyd-steinberg">{ui.floyd}</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
              ) : null}
            </div>
          ) : (
            <div className="space-y-4">
              <div className="space-y-2">
                <Label>{ui.ratio}</Label>
                <Select
                  onValueChange={(value) => setOption("ratio", value as DesignToolOptions["ratio"])}
                  value={options.ratio}
                >
                  <SelectTrigger aria-label={ui.ratio}>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="4:5">4:5</SelectItem>
                    <SelectItem value="1:1">1:1</SelectItem>
                    <SelectItem value="9:16">9:16</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-2">
                <Label htmlFor="poster-title">{ui.title}</Label>
                <Textarea
                  className="public-tool-textarea"
                  id="poster-title"
                  maxLength={180}
                  onChange={(event) => setOption("title", event.target.value)}
                  value={options.title}
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="poster-subtitle">{ui.subtitle}</Label>
                <Input
                  id="poster-subtitle"
                  maxLength={140}
                  onChange={(event) => setOption("subtitle", event.target.value)}
                  value={options.subtitle}
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="poster-detail">{ui.detail}</Label>
                <Input
                  id="poster-detail"
                  maxLength={100}
                  onChange={(event) => setOption("detail", event.target.value)}
                  value={options.detail}
                />
              </div>
            </div>
          )}
          {error ? (
            <p className="text-sm text-destructive" role="alert">
              {error}
            </p>
          ) : null}
          <div className="flex flex-wrap gap-2 border-t border-border pt-5">
            <Button disabled={!output || busy} onClick={downloadPng} type="button">
              <DownloadSimpleIcon />
              {ui.downloadPng}
            </Button>
            {page.kind === "ascii" ? (
              <Button
                disabled={!output?.text || busy}
                onClick={downloadText}
                type="button"
                variant="outline"
              >
                {ui.downloadTxt}
              </Button>
            ) : null}
          </div>
        </div>
        <div className="min-w-0 rounded-2xl border border-border bg-muted/25 p-4 md:p-6">
          <div className="mb-4 flex items-center justify-between">
            <h2 className="text-lg font-semibold">{ui.preview}</h2>
            <span className="text-xs text-muted-foreground">{previewStatus}</span>
          </div>
          <div className="public-tool-preview grid place-items-center overflow-hidden rounded-xl border border-border bg-background p-3">
            {renderPreview()}
          </div>
        </div>
      </div>
    </section>
  );
}
