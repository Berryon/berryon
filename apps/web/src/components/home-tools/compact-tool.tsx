import {
  ArrowCounterClockwise,
  DownloadSimple,
  Sparkle,
  UploadSimple,
  X,
} from "@phosphor-icons/react";
import { type ChangeEvent, type DragEvent, type ReactNode, useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { useTranslation } from "react-i18next";
import { BerryonLoader } from "@/components/common/berryon-loader";
import { CdnImage } from "@/components/common/cdn-image";
import { GenerationsPageLink } from "@/components/common/generations-page-link";
import { AddApiKeyButton } from "@/components/settings/add-api-key-button";
import { Button } from "@/components/ui/button";
import { getDesktopAiNeed } from "@/lib/api-keys";
import {
  downloadBlob,
  encodeImageBlob,
  fetchAsBlob,
  getImageExportFormatFromMimeType,
} from "@/lib/download-utils";
import { generationsPage } from "@/lib/generations-page";
import { queryClient } from "@/lib/query-client";
import { cn } from "@/lib/utils";
import type { ReferenceImageState } from "@/site/components/marketing/marketing-tool-reference-image";
import { accountCopy } from "@/site/data/locales/account";
import { componentCopy } from "@/site/data/locales/components";
import type { MarketingLocale } from "@/site/lib/i18n";
import { marketingAssetUrl } from "@/site/lib/marketing-assets";
import {
  getPrimaryImageResult,
  type MarketingToolTaskSummary,
  readStorage,
} from "@/site/lib/marketing-tools-api";
import { getHomeToolBySlug, type HomeToolExampleItem } from "./home-tool-catalog";
import { type CompareBackdrop, ToolCompareStage } from "./tool-compare-stage";

export type CompactPresentation = { container?: HTMLDivElement | null; owner: string };

type Props = {
  compact: CompactPresentation;
  slug: string;
  locale: MarketingLocale;
  sourceKey: string;
  task: MarketingToolTaskSummary | null;
  reference: ReferenceImageState | null;
  referenceError: string | null;
  error: string | null;
  busy: boolean;
  canSubmit: boolean;
  onFile: (file: File | null) => void;
  onSubmit: () => void;
  children?: ReactNode;
};

const ACCEPTED_TYPES = "image/png,image/jpeg,image/webp";

function resolveCopyLang(locale: MarketingLocale): "en" | "zh-CN" {
  return locale === "zh-CN" ? "zh-CN" : "en";
}

function getActionLabel(t: (key: string) => string, slug: string, fallback: string) {
  switch (slug) {
    case "ai-background-remover":
    case "ai-background-changer":
    case "ai-image-upscaler":
    case "ai-watermark-remover":
      return t(`actions.${slug}`);
    default:
      return fallback;
  }
}

export function CompactTool({
  compact,
  slug,
  locale,
  sourceKey,
  task,
  reference,
  referenceError,
  error,
  busy,
  canSubmit,
  onFile,
  onSubmit,
  children,
}: Props) {
  const { t } = useTranslation("app", { keyPrefix: "homeTools" });
  const copy = componentCopy[locale].marketingToolRunner;
  const account = accountCopy[locale];
  const lang = resolveCopyLang(locale);
  const toolMeta = getHomeToolBySlug(slug);
  const examples = toolMeta?.examples ?? [];

  const result = getPrimaryImageResult(task);
  const need = getDesktopAiNeed(task?.errorCode);
  const [dismissed, setDismissed] = useState<string>();
  const [downloadError, setDownloadError] = useState(false);
  const [size, setSize] = useState("");
  const [exampleIndex, setExampleIndex] = useState(0);
  const [backdrop, setBackdrop] = useState<CompareBackdrop>("checkerboard");
  const [resultView, setResultView] = useState<"compare" | "result">("compare");
  const [isDragging, setIsDragging] = useState(false);
  const [loadingSample, setLoadingSample] = useState(false);
  const [sampleError, setSampleError] = useState<string | null>(null);

  const completed = task?.status === "succeeded" ? task.id : undefined;
  const showingResult = Boolean(completed && result && dismissed !== completed);
  const cutout = slug === "ai-background-remover";

  useEffect(() => {
    if (!completed) return;
    void queryClient.invalidateQueries({ queryKey: ["marketing-history", compact.owner] });
    void queryClient.invalidateQueries({ queryKey: ["user", "me", compact.owner] });
  }, [completed, compact.owner]);

  if (compact.container === null) return null;

  const saved = readStorage(`${sourceKey}:source`)?.split("\n");
  const persistedSource = saved && saved[0] === task?.id ? saved[1] : undefined;
  const sourceForCompare = persistedSource ?? reference?.previewUrl ?? undefined;
  const activeExample: HomeToolExampleItem | undefined = examples[exampleIndex] ?? examples[0];

  async function download() {
    if (!result) return;
    setDownloadError(false);
    try {
      let blob = await fetchAsBlob(result.url);
      if (cutout && blob.type !== "image/png") blob = await encodeImageBlob(blob, "png");
      const ext =
        getImageExportFormatFromMimeType(blob.type) ?? result.url.split("?")[0].split(".").pop();
      downloadBlob(blob, `${slug}-${result.mediaId}.${ext}`);
    } catch {
      setDownloadError(true);
    }
  }

  async function loadSample(sample: HomeToolExampleItem) {
    if (busy || loadingSample) return;
    setLoadingSample(true);
    setSampleError(null);
    try {
      const blob = await fetchAsBlob(marketingAssetUrl(sample.beforeSrc));
      const file = new File([blob], sample.sampleFileName, {
        type: blob.type || "image/webp",
      });
      if (completed) setDismissed(completed);
      onFile(file);
    } catch {
      setSampleError(t("stage.sampleLoadError"));
    } finally {
      setLoadingSample(false);
    }
  }

  function handleInputChange(event: ChangeEvent<HTMLInputElement>) {
    const file = event.currentTarget.files?.[0] ?? null;
    event.currentTarget.value = "";
    if (!file) return;
    if (completed) setDismissed(completed);
    setSampleError(null);
    onFile(file);
  }

  function handleDrop(event: DragEvent<HTMLLabelElement>) {
    event.preventDefault();
    setIsDragging(false);
    if (busy) return;
    const file = event.dataTransfer.files?.[0] ?? null;
    if (!file) return;
    if (completed) setDismissed(completed);
    setSampleError(null);
    onFile(file);
  }

  function renderVisualStage() {
    if (showingResult && result) {
      return (
        <div className="flex flex-col gap-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/12 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-600 dark:text-emerald-400">
                {t("stage.resultBadge")}
              </span>
              {size && <span className="font-mono text-xs text-muted-foreground">{size}</span>}
            </div>
            <div className="flex flex-wrap items-center gap-1.5">
              {sourceForCompare && (
                <div className="inline-flex rounded-lg border border-border/80 bg-muted/40 p-0.5 text-[11px]">
                  <button
                    type="button"
                    onClick={() => setResultView("compare")}
                    className={cn(
                      "rounded-md px-2 py-0.5 font-medium transition-colors",
                      resultView === "compare"
                        ? "bg-background text-foreground shadow-2xs"
                        : "text-muted-foreground hover:text-foreground",
                    )}
                  >
                    {t("stage.viewCompare")}
                  </button>
                  <button
                    type="button"
                    onClick={() => setResultView("result")}
                    className={cn(
                      "rounded-md px-2 py-0.5 font-medium transition-colors",
                      resultView === "result"
                        ? "bg-background text-foreground shadow-2xs"
                        : "text-muted-foreground hover:text-foreground",
                    )}
                  >
                    {t("stage.viewResult")}
                  </button>
                </div>
              )}
              {cutout && (
                <div className="inline-flex rounded-lg border border-border/80 bg-muted/40 p-0.5 text-[11px]">
                  <button
                    type="button"
                    onClick={() => setBackdrop("checkerboard")}
                    className={cn(
                      "rounded-md px-2 py-0.5 font-medium transition-colors",
                      backdrop === "checkerboard"
                        ? "bg-background text-foreground shadow-2xs"
                        : "text-muted-foreground hover:text-foreground",
                    )}
                  >
                    {t("stage.backdropChecker")}
                  </button>
                  <button
                    type="button"
                    onClick={() => setBackdrop("dark")}
                    className={cn(
                      "rounded-md px-2 py-0.5 font-medium transition-colors",
                      backdrop === "dark"
                        ? "bg-background text-foreground shadow-2xs"
                        : "text-muted-foreground hover:text-foreground",
                    )}
                  >
                    {t("stage.backdropDark")}
                  </button>
                </div>
              )}
            </div>
          </div>

          {sourceForCompare && resultView === "compare" ? (
            <ToolCompareStage
              beforeSrc={sourceForCompare}
              afterSrc={result.url}
              beforeLabel={t("before")}
              afterLabel={t("after")}
              ariaLabel={t("stage.sliderAriaLabel")}
              cutout={cutout}
              backdrop={backdrop}
              fit="contain"
              initialSplit={45}
              onAfterLoad={({ width, height }) => setSize(`${width} × ${height}`)}
            />
          ) : (
            <div
              className={cn(
                "relative flex aspect-[4/3] w-full items-center justify-center overflow-hidden rounded-xl border border-border/70 bg-muted/40",
                cutout && (backdrop === "dark" ? "cutout-backdrop-dark" : "cutout-checkerboard"),
              )}
            >
              <CdnImage
                alt={t("after")}
                src={result.url}
                className="h-full w-full object-contain"
                onLoad={(event) =>
                  setSize(
                    `${event.currentTarget.naturalWidth} × ${event.currentTarget.naturalHeight}`,
                  )
                }
              />
            </div>
          )}
        </div>
      );
    }

    if (reference?.previewUrl) {
      return (
        <div className="flex flex-col gap-3">
          <div className="flex items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-primary/10 px-2.5 py-0.5 text-[11px] font-semibold text-primary">
              {t("stage.uploadedBadge")}
            </span>
            <span className="truncate text-xs text-muted-foreground">{reference.fileName}</span>
          </div>
          <div className="relative flex aspect-[4/3] w-full items-center justify-center overflow-hidden rounded-xl border border-border/70 bg-muted/40">
            <CdnImage
              src={reference.previewUrl}
              alt={copy.referenceUpload.previewAlt}
              className="h-full w-full object-contain"
            />
            {busy && (
              <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 bg-background/80 px-6 text-center backdrop-blur-xs">
                <BerryonLoader size="region" />
                <div>
                  <p className="text-sm font-semibold text-foreground">
                    {t("stage.processingTitle")}
                  </p>
                  <p className="mt-1 text-xs text-muted-foreground">{t("stage.processingBody")}</p>
                </div>
              </div>
            )}
          </div>
        </div>
      );
    }

    if (activeExample) {
      return (
        <div className="flex flex-col gap-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <span className="inline-flex items-center gap-1 rounded-full bg-muted px-2.5 py-0.5 text-[11px] font-medium text-foreground">
                <Sparkle size={11} weight="fill" className="text-primary" aria-hidden={true} />
                {t("stage.samplePreviewBadge")}
              </span>
              <span className="text-xs text-muted-foreground">{t("stage.dragHint")}</span>
            </div>
            {cutout && (
              <div className="inline-flex rounded-lg border border-border/80 bg-muted/40 p-0.5 text-[11px]">
                <button
                  type="button"
                  onClick={() => setBackdrop("checkerboard")}
                  className={cn(
                    "rounded-md px-2 py-0.5 font-medium transition-colors",
                    backdrop === "checkerboard"
                      ? "bg-background text-foreground shadow-2xs"
                      : "text-muted-foreground hover:text-foreground",
                  )}
                >
                  {t("stage.backdropChecker")}
                </button>
                <button
                  type="button"
                  onClick={() => setBackdrop("dark")}
                  className={cn(
                    "rounded-md px-2 py-0.5 font-medium transition-colors",
                    backdrop === "dark"
                      ? "bg-background text-foreground shadow-2xs"
                      : "text-muted-foreground hover:text-foreground",
                  )}
                >
                  {t("stage.backdropDark")}
                </button>
              </div>
            )}
          </div>

          <ToolCompareStage
            beforeSrc={activeExample.beforeSrc}
            afterSrc={activeExample.afterSrc}
            beforeLabel={t("before")}
            afterLabel={t("after")}
            ariaLabel={t("stage.sliderAriaLabel")}
            cutout={activeExample.cutout}
            backdrop={backdrop}
            fit="cover"
            initialSplit={42}
          />

          <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-border/60 bg-muted/25 px-3 py-2.5">
            <div className="min-w-0 flex-1">
              <p className="text-xs font-semibold text-foreground">{activeExample.title[lang]}</p>
              <p className="mt-0.5 text-xs leading-relaxed text-muted-foreground">
                {activeExample.note[lang]}
              </p>
            </div>
            <Button
              type="button"
              size="sm"
              variant="secondary"
              disabled={busy || loadingSample}
              onClick={() => void loadSample(activeExample)}
              className="shrink-0"
            >
              {loadingSample ? t("stage.loadingSample") : t("stage.trySample")}
            </Button>
          </div>

          {examples.length > 1 && (
            <div className="flex items-center gap-2">
              <span className="shrink-0 text-[11px] font-medium text-muted-foreground">
                {t("stage.moreExamples")}
              </span>
              <div className="flex flex-wrap gap-1.5">
                {examples.map((sample, index) => {
                  const selected = index === exampleIndex;
                  return (
                    <button
                      key={sample.id}
                      type="button"
                      onClick={() => setExampleIndex(index)}
                      className={cn(
                        "flex items-center gap-2 rounded-lg border p-1 pr-2.5 text-left transition-colors",
                        selected
                          ? "border-primary bg-primary/8 text-foreground"
                          : "border-border/70 bg-card/60 text-muted-foreground hover:border-border hover:text-foreground",
                      )}
                    >
                      <CdnImage
                        src={sample.afterSrc}
                        alt=""
                        loading="eager"
                        decoding="async"
                        className={cn(
                          "h-7 w-7 rounded-md object-cover",
                          sample.cutout && "cutout-checkerboard-dark",
                        )}
                      />
                      <span className="text-[11.5px] font-medium">{sample.title[lang]}</span>
                    </button>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      );
    }

    return null;
  }

  const inputId = `${slug}-image`;
  const actionLabel = getActionLabel(t, slug, copy.generateResult);

  const content = (
    <div
      data-home-ai-tool-studio={slug}
      className="grid gap-6 lg:grid-cols-[minmax(0,1.25fr)_minmax(310px,0.9fr)] lg:items-start"
    >
      <div className="min-w-0">{renderVisualStage()}</div>

      <div className="flex min-w-0 flex-col gap-4 rounded-2xl border border-border/70 bg-card/50 p-4">
        <fieldset disabled={busy} className="grid min-w-0 gap-4">
          <div className="grid gap-2">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-semibold text-foreground">{t("stage.stepUpload")}</span>
              {reference?.previewUrl && (
                <div className="flex items-center gap-1">
                  <label
                    htmlFor={inputId}
                    className="cursor-pointer rounded-md px-2 py-0.5 text-[11px] font-medium text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
                  >
                    {t("stage.replaceFile")}
                  </label>
                  <button
                    type="button"
                    onClick={() => {
                      if (completed) setDismissed(completed);
                      onFile(null);
                    }}
                    aria-label={t("stage.clearFile")}
                    className="inline-flex h-6 w-6 items-center justify-center rounded-md text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
                  >
                    <X size={13} />
                  </button>
                </div>
              )}
            </div>

            <label
              htmlFor={inputId}
              onDragEnter={() => setIsDragging(true)}
              onDragLeave={() => setIsDragging(false)}
              onDragOver={(event) => event.preventDefault()}
              onDrop={handleDrop}
              className={cn(
                "flex cursor-pointer items-center gap-3 rounded-xl border border-dashed border-border bg-background/60 p-3.5 transition-colors hover:border-foreground/35 hover:bg-muted/35",
                isDragging && "border-primary bg-primary/5",
                busy && "cursor-not-allowed opacity-60",
              )}
            >
              {reference?.previewUrl ? (
                <>
                  <CdnImage
                    src={reference.previewUrl}
                    alt={copy.referenceUpload.previewAlt}
                    className="h-12 w-12 shrink-0 rounded-lg border border-border/60 object-cover"
                  />
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-xs font-medium text-foreground">
                      {reference.fileName}
                    </p>
                    <p className="mt-0.5 text-[11px] text-muted-foreground">
                      {t("stage.dropHint")}
                    </p>
                  </div>
                </>
              ) : (
                <div className="flex w-full flex-col items-center py-3 text-center">
                  <span className="flex h-10 w-10 items-center justify-center rounded-xl border border-border/80 bg-card text-muted-foreground">
                    <UploadSimple size={18} />
                  </span>
                  <p className="mt-2.5 text-xs font-medium text-foreground">
                    {t("stage.dropPrompt")}
                  </p>
                  <p className="mt-1 text-[11px] text-muted-foreground">{t("stage.dropHint")}</p>
                </div>
              )}
              <input
                accept={ACCEPTED_TYPES}
                className="sr-only"
                id={inputId}
                onChange={handleInputChange}
                type="file"
              />
            </label>

            {referenceError && (
              <p role="alert" className="text-xs text-destructive">
                {referenceError}
              </p>
            )}
            {sampleError && (
              <p role="alert" className="text-xs text-destructive">
                {sampleError}
              </p>
            )}
          </div>

          {children && <div className="border-t border-border/60 pt-3.5">{children}</div>}

          {cutout && (
            <p className="rounded-xl border border-border/60 bg-muted/30 px-3 py-2 text-xs leading-relaxed text-muted-foreground">
              {t("stage.cutoutNote")}
            </p>
          )}

          {slug === "ai-watermark-remover" && (
            <p className="rounded-xl border border-border/60 bg-muted/30 px-3 py-2 text-xs leading-relaxed text-muted-foreground">
              {copy.automaticWatermark.rightsNote}
            </p>
          )}
        </fieldset>

        {showingResult && result ? (
          <div className="grid gap-2 pt-1">
            <Button onClick={download} className="w-full">
              <DownloadSimple size={16} />
              {account.download}
            </Button>
            <Button
              variant="outline"
              className="w-full"
              onClick={() => {
                setDismissed(completed);
                setDownloadError(false);
                onFile(null);
              }}
            >
              <ArrowCounterClockwise size={15} />
              {t("again")}
            </Button>
            {generationsPage ? (
              <GenerationsPageLink page={generationsPage} locale={locale} className="w-full" />
            ) : null}
            {downloadError && (
              <p role="alert" className="text-xs text-destructive">
                {account.downloadFailed}
              </p>
            )}
          </div>
        ) : (
          <Button
            disabled={!canSubmit || busy}
            aria-busy={busy}
            onClick={onSubmit}
            className="w-full"
          >
            {busy ? copy.generating : actionLabel}
          </Button>
        )}

        {error && (
          <p
            role="alert"
            className="rounded-lg border border-destructive/30 bg-destructive/8 px-3 py-2 text-xs text-destructive"
          >
            {error}
          </p>
        )}
        {error && need ? (
          <div className="flex flex-wrap gap-2 empty:hidden">
            <AddApiKeyButton need={need} />
          </div>
        ) : null}
      </div>
    </div>
  );

  return compact.container ? createPortal(content, compact.container) : content;
}
