import { ArrowRightIcon, ImageSquareIcon, WarningCircleIcon } from "@phosphor-icons/react";
import { useState } from "react";
import { BerryonLoader } from "@/components/common/berryon-loader";
import { CdnImage } from "@/components/common/cdn-image";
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
  let frameClass = "public-tool-preview rounded-2xl bg-muted/50";
  let panelClass = "grid content-start gap-4 border-border/75 border-t pt-5 lg:border-t-0 lg:pt-0";
  if (compact) {
    frameClass =
      "relative mx-auto h-64 max-h-[60dvh] w-full max-w-64 overflow-hidden rounded-xl bg-muted/50";
    panelClass = "grid content-start gap-3";
  }
  if (isWorkspace) {
    frameClass = scrollResult
      ? "public-tool-preview public-tool-preview--scroll rounded-2xl bg-muted/50"
      : "public-tool-preview rounded-2xl bg-muted/50";
    panelClass =
      "relative flex min-w-0 flex-col overflow-hidden rounded-[1.35rem] border border-border/75 bg-background/70";
  }
  let continueButtonClass =
    "inline-flex h-11 items-center justify-center gap-2 rounded-lg bg-primary px-4 font-semibold text-primary-foreground text-sm disabled:cursor-not-allowed disabled:opacity-50";
  if (compact) {
    continueButtonClass =
      "inline-flex h-9 items-center justify-center gap-2 rounded-lg bg-primary px-3 font-semibold text-primary-foreground text-sm disabled:cursor-not-allowed disabled:opacity-50";
  }
  if (isWorkspace) {
    continueButtonClass =
      "m-4 mt-auto inline-flex h-11 items-center justify-center gap-2 rounded-xl bg-primary px-4 font-semibold text-primary-foreground text-sm disabled:cursor-not-allowed disabled:opacity-50";
  }

  return (
    <div className={panelClass}>
      <div
        className={
          isWorkspace
            ? "flex items-center justify-between gap-3 px-4 pt-4"
            : "flex items-center justify-between gap-3"
        }
      >
        <div className="flex items-center gap-2 text-muted-foreground text-sm">
          <ImageSquareIcon className="h-4 w-4" />
          {showExample ? copy.exampleResult : resultLabel}
        </div>
        <span className="rounded-full bg-muted/55 px-2.5 py-1 text-muted-foreground text-xs">
          {showExample ? copy.promptEvidence.preview : getLocalizedTaskStatusLabel(task, copy)}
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
        <p
          className={`flex items-start gap-2 text-destructive text-sm leading-6 ${isWorkspace ? "px-4" : ""}`}
        >
          <WarningCircleIcon className="mt-1 h-4 w-4 shrink-0" />
          {error}
        </p>
      ) : null}

      {primaryResult && !compact ? (
        <div
          className={
            isWorkspace
              ? "border-border/75 border-t px-4 pt-4 text-sm leading-6"
              : "border-border/75 border-t pt-4 text-sm leading-6"
          }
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
