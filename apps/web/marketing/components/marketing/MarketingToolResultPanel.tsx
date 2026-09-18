import {
  ArrowRightIcon,
  ImageSquareIcon,
  SpinnerGapIcon,
  WarningCircleIcon,
} from "@phosphor-icons/react";
import { useState } from "react";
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
  compact = false,
  presentation = "default",
  status,
  task,
}: Props) {
  const [lightboxOpen, setLightboxOpen] = useState(false);
  const resultAlt = `${pageTitle} result`;
  const isWorkspace = presentation === "workspace";
  let frameClass = "relative overflow-hidden rounded-2xl bg-muted/50";
  let panelClass = "grid content-start gap-4 border-border/75 border-t pt-5 lg:border-t-0 lg:pt-0";
  if (compact) {
    frameClass = "relative mx-auto w-full max-h-64 max-w-64 overflow-hidden rounded-xl bg-muted/50";
    panelClass = "grid content-start gap-3";
  }
  if (isWorkspace) {
    frameClass = "relative min-h-80 flex-1 overflow-hidden bg-black";
    panelClass =
      "relative flex min-h-80 flex-col overflow-hidden rounded-[1.35rem] bg-black text-white";
  }
  let continueButtonClass =
    "inline-flex h-11 items-center justify-center gap-2 rounded-lg bg-primary px-4 font-semibold text-primary-foreground text-sm disabled:cursor-not-allowed disabled:opacity-50";
  if (compact) {
    continueButtonClass =
      "inline-flex h-9 items-center justify-center gap-2 rounded-lg bg-primary px-3 font-semibold text-primary-foreground text-sm disabled:cursor-not-allowed disabled:opacity-50";
  }
  if (isWorkspace) {
    continueButtonClass =
      "m-4 inline-flex h-11 items-center justify-center gap-2 rounded-xl bg-white px-4 font-semibold text-black text-sm disabled:cursor-not-allowed disabled:border disabled:border-white/15 disabled:bg-white/10 disabled:text-white/45";
  }

  return (
    <div className={panelClass}>
      <div
        className={
          isWorkspace
            ? "absolute inset-x-4 top-4 z-10 flex items-center justify-between gap-3"
            : "flex items-center justify-between gap-3"
        }
      >
        <div
          className={`flex items-center gap-2 text-sm ${isWorkspace ? "text-white/80" : "text-muted-foreground"}`}
        >
          <ImageSquareIcon className="h-4 w-4" />
          {copy.result}
        </div>
        <span
          className={`rounded-full px-2.5 py-1 text-xs ${isWorkspace ? "bg-black/65 text-white backdrop-blur" : "bg-muted/55 text-muted-foreground"}`}
        >
          {getLocalizedTaskStatusLabel(task, copy)}
        </span>
      </div>

      <div
        className={frameClass}
        data-result-aspect-ratio={resultAspectRatio}
        data-testid="marketing-tool-result-frame"
        style={{ aspectRatio: resultAspectRatio }}
      >
        {primaryResult ? (
          <button
            aria-label={copy.enlargeResult}
            className="block h-full w-full cursor-zoom-in"
            onClick={() => setLightboxOpen(true)}
            type="button"
          >
            <CdnImage
              alt={resultAlt}
              className="h-full w-full object-cover"
              src={primaryResult.url}
            />
          </button>
        ) : emptyPreview && status === "idle" && !hasActiveTask ? (
          <CdnImage
            alt={emptyPreview.alt}
            className="h-full w-full object-cover"
            src={emptyPreview.src}
          />
        ) : (
          <div
            className={`flex h-full items-center justify-center p-6 text-center text-sm ${isWorkspace ? "text-white/65" : "text-muted-foreground"}`}
          >
            {status === "submitting" || hasActiveTask ? (
              <span className="inline-flex items-center gap-2">
                <SpinnerGapIcon className="h-4 w-4 animate-spin" />
                {copy.generating}
              </span>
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
              ? "border-white/15 border-t px-4 pt-4 text-sm leading-6"
              : "border-border/75 border-t pt-4 text-sm leading-6"
          }
          data-testid="marketing-tool-result-handoff"
        >
          <p className={isWorkspace ? "font-medium text-white" : "font-medium text-foreground"}>
            {copy.resultHandoff.title}
          </p>
          <p
            className={`mt-1 text-xs leading-5 ${isWorkspace ? "text-white/65" : "text-muted-foreground"}`}
          >
            {copy.resultHandoff.body}
          </p>
          {modelHref ? (
            <a
              className={`mt-2 inline-flex items-center gap-1.5 font-medium text-xs ${isWorkspace ? "text-white" : "text-primary"}`}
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
        disabled={!primaryResult || isContinuing}
        onClick={onContinue}
        type="button"
      >
        {isContinuing ? <SpinnerGapIcon className="h-4 w-4 animate-spin" /> : null}
        {copy.continueInCanvas}
        <ArrowRightIcon className="h-4 w-4" />
      </button>

      <Dialog onOpenChange={setLightboxOpen} open={lightboxOpen}>
        <DialogContent
          className="max-h-[92vh] max-w-[min(92vw,56rem)] overflow-hidden border-border bg-background p-3"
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
                className="max-h-[calc(92vh-2rem)] w-full object-contain"
                src={primaryResult.url}
              />
            </button>
          ) : null}
        </DialogContent>
      </Dialog>
    </div>
  );
}
