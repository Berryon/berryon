import { ArrowRightIcon, ImageSquareIcon, WarningCircleIcon } from "@phosphor-icons/react";
import { useState } from "react";
import { BerryonLoader } from "@/components/common/berryon-loader";
import { CdnImage } from "@/components/common/cdn-image";
import { PublicStageViewfinder } from "@/components/public/public-stage-viewfinder";
import { Dialog, DialogContent } from "@/components/ui/dialog";
import type { MarketingToolTaskSummary } from "../../lib/marketing-tools-api";
import { getLocalizedTaskStatusLabel } from "./marketing-tool-runner-helpers";
import type { MarketingToolRunnerCopy } from "./marketing-tool-runner-types";

type PrimaryResult = NonNullable<MarketingToolTaskSummary["results"]>[number] | null;

type Props = {
  copy: MarketingToolRunnerCopy;
  emptyPreview?: { alt: string; src: string };
  error: string | null;
  hasActiveTask: boolean;
  isContinuing: boolean;
  modelHref: string | null;
  onContinue: () => void;
  pageTitle: string;
  primaryResult: PrimaryResult;
  resultAspectRatio: string;
  resultLabel?: string;
  resultLayout?: "contain" | "scroll";
  compact?: boolean;
  presentation?: "default" | "workspace";
  specLabel?: string;
  status: "idle" | "submitting" | "polling" | "succeeded" | "failed";
  task: MarketingToolTaskSummary | null;
};

export function MarketingToolResultPanel({
  copy,
  emptyPreview,
  error,
  hasActiveTask,
  isContinuing,
  modelHref,
  onContinue,
  pageTitle,
  primaryResult,
  resultAspectRatio,
  resultLabel = copy.result,
  resultLayout = "contain",
  compact = false,
  presentation = "default",
  specLabel,
  status,
  task,
}: Props) {
  const [lightboxOpen, setLightboxOpen] = useState(false);
  const resultAlt = `${pageTitle} result`;
  const isWorkspace = presentation === "workspace";
  const scrollResult = resultLayout === "scroll";
  const showExample = Boolean(
    emptyPreview && status === "idle" && !hasActiveTask && !primaryResult && !task && !error,
  );
  const statusBadgeLabel = showExample
    ? copy.promptEvidence.preview
    : getLocalizedTaskStatusLabel(task, copy);

  let workspaceHeaderLabel = resultLabel;
  if (specLabel) workspaceHeaderLabel = specLabel;
  else if (showExample) workspaceHeaderLabel = copy.exampleResult;

  if (isWorkspace) {
    let mediaContent = (
      <PublicStageViewfinder
        aspectRatio={scrollResult ? "9:16" : resultAspectRatio}
        label={copy.emptyResult}
        tone="light"
      />
    );
    if (primaryResult) {
      mediaContent = (
        <button
          aria-label={copy.enlargeResult}
          className={
            scrollResult
              ? "block w-full cursor-zoom-in"
              : "flex h-full w-full cursor-zoom-in items-center justify-center"
          }
          onClick={() => setLightboxOpen(true)}
          type="button"
        >
          <CdnImage
            alt={resultAlt}
            className={
              scrollResult
                ? "public-tool-media-scroll rounded-xl"
                : "max-h-full max-w-full rounded-xl object-contain"
            }
            src={primaryResult.url}
          />
        </button>
      );
    } else if (showExample && emptyPreview) {
      mediaContent = (
        <CdnImage
          alt={emptyPreview.alt}
          className="max-h-full max-w-full rounded-xl object-contain"
          src={emptyPreview.src}
        />
      );
    } else if (status === "submitting" || hasActiveTask) {
      mediaContent = <BerryonLoader size="region" label={copy.generating} />;
    }

    const useScrollBox = scrollResult && Boolean(primaryResult);

    return (
      <div className="public-model-stage public-model-stage--light">
        <div className="flex shrink-0 items-center justify-between gap-3 border-border/70 border-b px-4 py-3">
          <span className="inline-flex min-w-0 items-center gap-1.5 rounded-full border border-border/70 bg-background/85 px-2.5 py-1 font-medium text-foreground/85 text-xs">
            <ImageSquareIcon className="h-3.5 w-3.5 shrink-0 text-muted-foreground" />
            <span className="truncate">{workspaceHeaderLabel}</span>
          </span>
          <span className="shrink-0 rounded-full border border-border/70 bg-background/80 px-2.5 py-1 text-muted-foreground text-xs capitalize">
            {statusBadgeLabel}
          </span>
        </div>

        <div
          className={useScrollBox ? "public-model-stage-media--scroll" : "public-model-stage-media"}
          data-result-aspect-ratio={resultAspectRatio}
          data-testid="marketing-tool-result-frame"
        >
          <div
            className={
              useScrollBox
                ? "public-model-stage-media-scroll-inner"
                : "public-model-stage-media-inner"
            }
          >
            {mediaContent}
          </div>
        </div>

        {error ? (
          <p className="flex shrink-0 items-start gap-2 border-border/70 border-t bg-background/80 px-4 py-3 text-destructive text-sm leading-6">
            <WarningCircleIcon className="mt-1 h-4 w-4 shrink-0" />
            {error}
          </p>
        ) : null}

        {primaryResult ? (
          <div className="flex shrink-0 flex-wrap items-center justify-between gap-3 border-border/70 border-t bg-background/85 px-4 py-3">
            {!compact ? (
              <div
                className="min-w-0 text-xs leading-5"
                data-testid="marketing-tool-result-handoff"
              >
                <p className="font-medium text-foreground">{copy.resultHandoff.title}</p>
                <p className="text-muted-foreground">{copy.resultHandoff.body}</p>
                {modelHref ? (
                  <a
                    className="mt-1 inline-flex items-center gap-1 font-medium text-primary"
                    href={modelHref}
                  >
                    {copy.runSettings.viewModel}
                    <ArrowRightIcon className="h-3 w-3" />
                  </a>
                ) : null}
              </div>
            ) : null}
            <button
              aria-busy={isContinuing}
              aria-label={copy.continueInCanvas}
              className="inline-flex h-10 shrink-0 items-center justify-center gap-2 rounded-xl bg-primary px-4 font-semibold text-primary-foreground text-sm disabled:cursor-not-allowed disabled:opacity-50"
              disabled={isContinuing}
              onClick={onContinue}
              type="button"
            >
              {isContinuing ? <BerryonLoader size="inline" label={copy.continueInCanvas} /> : null}
              {copy.continueInCanvas}
              <ArrowRightIcon className="h-4 w-4" />
            </button>
          </div>
        ) : null}

        <Dialog onOpenChange={setLightboxOpen} open={lightboxOpen}>
          <DialogContent
            className={
              scrollResult
                ? "max-h-[92vh] max-w-[min(92vw,32rem)] overflow-y-auto border-border bg-background p-3"
                : "max-h-[92vh] max-w-[min(92vw,56rem)] overflow-hidden border-border bg-background p-3"
            }
            srDescription={resultAlt}
            srTitle={copy.enlargeResult}
          >
            {primaryResult ? (
              <button
                className="block w-full cursor-zoom-out"
                onClick={() => setLightboxOpen(false)}
                type="button"
              >
                <CdnImage
                  alt={resultAlt}
                  className={
                    scrollResult ? "h-auto w-full" : "max-h-[calc(92vh-2rem)] w-full object-contain"
                  }
                  src={primaryResult.url}
                />
              </button>
            ) : null}
          </DialogContent>
        </Dialog>
      </div>
    );
  }

  let frameClass = "public-tool-preview rounded-2xl bg-muted/50";
  let panelClass = "grid content-start gap-4 border-border/75 border-t pt-5 lg:border-t-0 lg:pt-0";
  if (compact) {
    frameClass =
      "relative mx-auto h-64 max-h-[60dvh] w-full max-w-64 overflow-hidden rounded-xl bg-muted/50";
    panelClass = "grid content-start gap-3";
  }
  const continueButtonClass = compact
    ? "inline-flex h-9 items-center justify-center gap-2 rounded-lg bg-primary px-3 font-semibold text-primary-foreground text-sm disabled:cursor-not-allowed disabled:opacity-50"
    : "inline-flex h-11 items-center justify-center gap-2 rounded-lg bg-primary px-4 font-semibold text-primary-foreground text-sm disabled:cursor-not-allowed disabled:opacity-50";

  return (
    <div className={panelClass}>
      <div className="flex items-center justify-between gap-3">
        <div className="flex items-center gap-2 text-muted-foreground text-sm">
          <ImageSquareIcon className="h-4 w-4" />
          {showExample ? copy.exampleResult : resultLabel}
        </div>
        <span className="rounded-full bg-muted/55 px-2.5 py-1 text-muted-foreground text-xs">
          {statusBadgeLabel}
        </span>
      </div>

      <div
        className={frameClass}
        data-result-aspect-ratio={resultAspectRatio}
        data-testid="marketing-tool-result-frame"
      >
        {primaryResult ? (
          <button
            aria-label={copy.enlargeResult}
            className={
              scrollResult ? "block w-full cursor-zoom-in" : "block h-full w-full cursor-zoom-in"
            }
            onClick={() => setLightboxOpen(true)}
            type="button"
          >
            <CdnImage
              alt={resultAlt}
              className={scrollResult ? "public-tool-media-scroll" : "public-tool-media"}
              src={primaryResult.url}
            />
          </button>
        ) : showExample && emptyPreview ? (
          <CdnImage alt={emptyPreview.alt} className="public-tool-media" src={emptyPreview.src} />
        ) : (
          <div className="flex h-full items-center justify-center p-6 text-center text-muted-foreground text-sm">
            {status === "submitting" || hasActiveTask ? (
              <BerryonLoader size="region" label={copy.generating} />
            ) : (
              copy.emptyResult
            )}
          </div>
        )}
      </div>

      {error ? (
        <p className="flex items-start gap-2 text-destructive text-sm leading-6">
          <WarningCircleIcon className="mt-1 h-4 w-4 shrink-0" />
          {error}
        </p>
      ) : null}

      {primaryResult && !compact ? (
        <div
          className="border-border/75 border-t pt-4 text-sm leading-6"
          data-testid="marketing-tool-result-handoff"
        >
          <p className="font-medium text-foreground">{copy.resultHandoff.title}</p>
          <p className="mt-1 text-muted-foreground text-xs leading-5">{copy.resultHandoff.body}</p>
          {modelHref ? (
            <a
              className="mt-2 inline-flex items-center gap-1.5 font-medium text-primary text-xs"
              href={modelHref}
            >
              {copy.runSettings.viewModel}
              <ArrowRightIcon className="h-3.5 w-3.5" />
            </a>
          ) : null}
        </div>
      ) : null}

      <button
        className={continueButtonClass}
        aria-label={copy.continueInCanvas}
        aria-busy={isContinuing}
        disabled={!primaryResult || isContinuing}
        onClick={onContinue}
        type="button"
      >
        {isContinuing ? <BerryonLoader size="inline" label={copy.continueInCanvas} /> : null}
        {copy.continueInCanvas}
        <ArrowRightIcon className="h-4 w-4" />
      </button>

      <Dialog onOpenChange={setLightboxOpen} open={lightboxOpen}>
        <DialogContent
          className={
            scrollResult
              ? "max-h-[92vh] max-w-[min(92vw,32rem)] overflow-y-auto border-border bg-background p-3"
              : "max-h-[92vh] max-w-[min(92vw,56rem)] overflow-hidden border-border bg-background p-3"
          }
          srDescription={resultAlt}
          srTitle={copy.enlargeResult}
        >
          {primaryResult ? (
            <button
              className="block w-full cursor-zoom-out"
              onClick={() => setLightboxOpen(false)}
              type="button"
            >
              <CdnImage
                alt={resultAlt}
                className={
                  scrollResult ? "h-auto w-full" : "max-h-[calc(92vh-2rem)] w-full object-contain"
                }
                src={primaryResult.url}
              />
            </button>
          ) : null}
        </DialogContent>
      </Dialog>
    </div>
  );
}
