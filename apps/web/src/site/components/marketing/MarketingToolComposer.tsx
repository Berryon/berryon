import { ArrowRightIcon, ImageSquareIcon, SparkleIcon } from "@phosphor-icons/react";
import type { AIModel } from "@repo/shared";
import type { ReactNode, RefObject } from "react";
import { BerryonLoader } from "@/components/common/berryon-loader";
import { CdnImage } from "@/components/common/cdn-image";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { isBillingEnabled } from "@/lib/billing-display";
import type { MarketingPrompt, MarketingToolPage } from "../../data";
import { futureArtSlug } from "../../data/future-art";
import { isFixedStyleMarketingTool } from "../../data/internal-tool-prompts";
import { accountCopy } from "../../data/locales/account";
import { futureArtRunnerCopy } from "../../data/locales/future-art";
import {
  getToolPageExampleSection,
  getToolPageGallerySection,
} from "../../data/tool-page-examples";
import { formatQuoteUsd } from "../../lib/format-usd";
import type { MarketingLocale } from "../../lib/i18n";
import {
  estimateMarketingToolMicroUsd,
  getPromptAspectRatio,
  type MarketingToolTaskSummary,
} from "../../lib/marketing-tools-api";
import { MarketingToolPromptPanel } from "./MarketingToolPromptPanel";
import { MarketingToolReferenceUpload } from "./MarketingToolReferenceUpload";
import { MarketingToolResultPanel } from "./MarketingToolResultPanel";
import { MarketingToolRunSettings } from "./MarketingToolRunSettings";
import type { ReferenceImageState } from "./marketing-tool-reference-image";
import {
  type FutureArtTextRatio,
  futureArtTextRatios,
  type MarketingToolRunnerCopy,
} from "./marketing-tool-runner-types";

type ToolStatus = "idle" | "submitting" | "polling" | "succeeded" | "failed";
type PrimaryResult = NonNullable<MarketingToolTaskSummary["results"]>[number] | null;

type Props = {
  onRetryStatus?: () => void;
  thumbnailControls?: ReactNode;
  thumbnailCost?: ReactNode;
  thumbnailResultAction?: ReactNode;
  availablePrompts: MarketingPrompt[];
  unreadableSubmission?: boolean;
  onNewDraft?: () => void;
  pendingSubmission?: { prompt?: string; referenceImages?: string[]; aspectRatio: string };
  canSubmit: boolean;
  copy: MarketingToolRunnerCopy;
  error: string | null;
  fullCanvasUrl: string;
  hasActiveTask: boolean;
  hydrated: boolean;
  isAutomaticWatermarkTool: boolean;
  isContinuing: boolean;
  isLogoGenerator: boolean;
  isSignedIn: boolean;
  locale: MarketingLocale;
  modelHref: string | null;
  needsReferenceImage: boolean;
  onContinue: () => void;
  onOpenCanvas: () => void;
  onFutureArtRatioChange?: (ratio: FutureArtTextRatio) => void;
  onModelChange?: (model: AIModel) => void;
  onPromptChange: (prompt: string) => void;
  onPromptSelectChange: (slug: string) => void;
  onReferenceFileChange: (file: File | null) => void;
  onSubmit: () => void;
  page: Pick<MarketingToolPage, "slug" | "title" | "description" | "primaryKeyword">;
  presentation?: "default" | "model";
  primaryResult: PrimaryResult;
  prompt: string;
  promptTextareaRef: RefObject<HTMLTextAreaElement | null>;
  referenceImage: ReferenceImageState | null;
  referenceImageError: string | null;
  resultAspectRatio: string;
  runnerRef: RefObject<HTMLElement | null>;
  selectedPrompt: MarketingPrompt | undefined;
  selectedPromptSlug: string;
  sessionPending: boolean;
  showHeader: boolean;
  status: ToolStatus;
  submitDisabledReason: string | null;
  task: MarketingToolTaskSummary | null;
  titleLevel: "h1" | "h2";
  unresolvedPromptVariables: string[];
};

export function MarketingToolComposer({
  onRetryStatus,
  thumbnailControls,
  thumbnailCost,
  thumbnailResultAction,
  availablePrompts,
  canSubmit,
  pendingSubmission,
  unreadableSubmission,
  onNewDraft,
  copy,
  error,
  fullCanvasUrl,
  hasActiveTask,
  hydrated,
  isAutomaticWatermarkTool,
  isContinuing,
  isLogoGenerator,
  isSignedIn,
  locale,
  modelHref,
  needsReferenceImage,
  onContinue,
  onOpenCanvas,
  onFutureArtRatioChange,
  onModelChange,
  onPromptChange,
  onPromptSelectChange,
  onReferenceFileChange,
  onSubmit,
  page,
  presentation = "default",
  primaryResult,
  prompt,
  promptTextareaRef,
  referenceImage,
  referenceImageError,
  resultAspectRatio,
  runnerRef,
  selectedPrompt,
  selectedPromptSlug,
  sessionPending,
  showHeader,
  status,
  submitDisabledReason,
  task,
  titleLevel,
  unresolvedPromptVariables,
}: Props) {
  const TitleTag = titleLevel;
  const recoveryCopy = futureArtRunnerCopy[locale];
  const futureArt = page.slug === futureArtSlug ? recoveryCopy : undefined;
  const isThumbnail = page.slug === "ai-thumbnail-generator";
  const isCharacterSheet = page.slug === "ai-character-sheet-generator";
  const isClumsyScribble = page.slug === "clumsy-scribble-generator";
  const isFixedStyleTool = isFixedStyleMarketingTool(page.slug);
  const isUploadOnlyTool = isFixedStyleTool || isCharacterSheet;
  const referenceImageCount = referenceImage ? 1 : 0;
  const estimatedMicroUsd =
    isBillingEnabled() && isUploadOnlyTool
      ? estimateMarketingToolMicroUsd(selectedPrompt, { referenceImageCount })
      : null;
  const example =
    presentation === "model"
      ? undefined
      : getToolPageExampleSection(page.slug, locale)?.examples[0];
  const galleryExample =
    presentation === "model" || example
      ? undefined
      : getToolPageGallerySection(page.slug, locale)?.examples[0];
  let emptyPreview: { alt: string; src: string } | undefined;
  if (example) emptyPreview = { alt: example.afterAlt, src: example.afterSrc };
  else if (galleryExample) emptyPreview = { alt: galleryExample.alt, src: galleryExample.src };
  else if (isLogoGenerator && selectedPrompt) {
    emptyPreview = { alt: selectedPrompt.title, src: selectedPrompt.thumbnail };
  }
  let generateLabel: string = copy.signInToGenerate;
  if (isSignedIn) {
    generateLabel = isFixedStyleTool ? copy.fixedStyle.generate : copy.generateResult;
  }

  const generateButton = (
    <button
      className="inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-xl bg-primary px-5 py-3 font-semibold text-primary-foreground text-sm disabled:cursor-not-allowed disabled:opacity-60"
      aria-busy={status === "submitting" || hasActiveTask}
      disabled={!canSubmit || sessionPending}
      onClick={onSubmit}
      type="button"
    >
      {status === "submitting" || hasActiveTask ? (
        <BerryonLoader size="inline" label={copy.generating} />
      ) : (
        <SparkleIcon className="h-4 w-4" />
      )}
      {pendingSubmission ? recoveryCopy.resumeSubmission : generateLabel}
    </button>
  );

  return (
    <section
      className={`mx-auto w-full max-w-352 px-4 md:px-6 ${isLogoGenerator ? "scroll-mt-40 md:scroll-mt-28" : "scroll-mt-8"} ${
        showHeader ? "py-12 md:py-16" : "py-8 md:py-12"
      }`}
      data-hydrated={hydrated ? "true" : "false"}
      data-testid="marketing-tool-runner"
      id="marketing-tool-runner"
      ref={runnerRef}
    >
      {showHeader ? (
        <div className="mx-auto max-w-4xl text-center">
          <p className="inline-flex rounded-md border border-border bg-card px-2.5 py-1 font-bold text-[0.68rem]">
            {page.primaryKeyword}
          </p>
          <TitleTag className="mt-5 font-semibold font-serif text-5xl leading-[0.95] md:text-6xl">
            {page.title}
          </TitleTag>
          <p className="mx-auto mt-5 max-w-2xl text-muted-foreground leading-7">
            {page.description}
          </p>
        </div>
      ) : null}

      <div
        className={`public-tool-workbench mx-auto rounded-[1.75rem] border border-border/75 bg-card/45 p-4 shadow-sm ${showHeader ? "mt-10" : ""}`}
        data-testid="tool-workspace-preview"
      >
        <div
          className="public-tool-grid"
          data-presentation={presentation}
          data-testid="marketing-tool-composer"
        >
          <div className="flex min-w-0 flex-col gap-5 rounded-[1.35rem] bg-background/70 p-5">
            {presentation === "model" ? (
              <div>
                <p className="font-bold text-[0.68rem] text-muted-foreground tracking-[0.18em]">
                  {page.primaryKeyword}
                </p>
                <h2 className="mt-2 font-serif text-3xl leading-tight">{page.title}</h2>
              </div>
            ) : null}
            {pendingSubmission || unreadableSubmission ? (
              <div className="grid gap-2 text-sm">
                <p>
                  {unreadableSubmission
                    ? recoveryCopy.unreadableSubmission
                    : recoveryCopy.uncertainSubmission}
                </p>
                <button
                  className="justify-self-start underline"
                  type="button"
                  onClick={onNewDraft}
                  disabled={status === "submitting"}
                >
                  {recoveryCopy.newDraftAfterSubmission}
                </button>
              </div>
            ) : null}
            {pendingSubmission ? (
              <div className="grid gap-2 text-sm">
                {pendingSubmission.prompt ? (
                  <p className="whitespace-pre-wrap break-words">{pendingSubmission.prompt}</p>
                ) : null}
                {pendingSubmission.referenceImages?.[0] ? (
                  <CdnImage
                    src={pendingSubmission.referenceImages[0]}
                    alt={copy.referenceUpload.previewAlt}
                    className="h-28 w-full object-contain"
                  />
                ) : null}
                <p>
                  {copy.runSettings.format}: {pendingSubmission.aspectRatio}
                </p>
              </div>
            ) : null}
            {futureArt && !pendingSubmission ? (
              <label className="grid gap-2 font-medium text-sm">
                {futureArt.briefLabel}
                <textarea
                  className="public-tool-textarea min-h-28 w-full resize-y rounded-xl border border-input bg-background/70 p-4 font-normal leading-6"
                  value={prompt}
                  ref={promptTextareaRef}
                  onChange={(event) => onPromptChange(event.target.value)}
                  maxLength={6000}
                  placeholder={futureArt.briefPlaceholder}
                />
              </label>
            ) : null}
            {!pendingSubmission && (needsReferenceImage || futureArt) ? (
              <div className="min-w-0" data-testid="marketing-tool-reference-column">
                <div className="mb-3 flex items-center gap-2 text-muted-foreground text-sm">
                  <ImageSquareIcon className="h-4 w-4 shrink-0" />
                  {isFixedStyleTool
                    ? copy.fixedStyle.source
                    : (futureArt?.optionalPhotoLabel ?? copy.referenceUpload.title)}
                </div>
                <MarketingToolReferenceUpload
                  copy={copy.referenceUpload}
                  error={referenceImageError}
                  fileName={referenceImage?.fileName ?? null}
                  onFileChange={onReferenceFileChange}
                  previewUrl={referenceImage?.previewUrl ?? null}
                />
                {futureArt && referenceImage ? (
                  <button
                    className="mt-2 text-sm underline"
                    type="button"
                    onClick={() => onReferenceFileChange(null)}
                  >
                    {futureArt.removePhotoLabel}
                  </button>
                ) : null}
              </div>
            ) : null}
            {futureArt && !referenceImage && !pendingSubmission ? (
              <div className="space-y-2">
                <Label htmlFor="future-art-format">{copy.runSettings.format}</Label>
                <Select
                  value={getPromptAspectRatio(selectedPrompt)}
                  disabled={status === "submitting" || hasActiveTask}
                  onValueChange={(value) => {
                    const ratio = futureArtTextRatios.find((item) => item === value);
                    if (ratio) onFutureArtRatioChange?.(ratio);
                  }}
                >
                  <SelectTrigger id="future-art-format" className="w-full">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {futureArtTextRatios.map((ratio) => (
                      <SelectItem key={ratio} value={ratio}>
                        {futureArt.formats[ratio]}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            ) : null}
            {thumbnailControls}
            {isAutomaticWatermarkTool ? (
              <>
                <AutomaticWatermarkSummary copy={copy.automaticWatermark} />
                <AutomaticWatermarkPanel copy={copy.automaticWatermark} />
              </>
            ) : null}
            {!futureArt &&
            !isUploadOnlyTool &&
            !isClumsyScribble &&
            !isAutomaticWatermarkTool &&
            !isThumbnail ? (
              <MarketingToolPromptPanel
                copy={copy}
                locale={locale}
                mode={isLogoGenerator ? "logo-style" : "prompt"}
                onModelChange={onModelChange}
                onPromptChange={onPromptChange}
                onPromptSelectChange={onPromptSelectChange}
                pageSlug={page.slug}
                prompt={prompt}
                promptTextareaRef={promptTextareaRef}
                prompts={availablePrompts}
                selectedPrompt={selectedPrompt}
                selectedPromptSlug={selectedPromptSlug}
                showEvidence={false}
                showRunSettings={false}
                unresolvedVariables={unresolvedPromptVariables}
                variant={presentation === "model" ? "model" : "composer"}
              />
            ) : null}
            <div className="grid min-w-0 gap-3 border-border/75 border-t pt-4">
              {thumbnailCost}
              {isUploadOnlyTool && estimatedMicroUsd !== null ? (
                <p
                  className="text-muted-foreground text-sm"
                  data-testid="marketing-tool-cost-estimate"
                >
                  {copy.runSettings.costEstimate}: {formatQuoteUsd(estimatedMicroUsd)}
                </p>
              ) : null}
              {isUploadOnlyTool || isThumbnail || pendingSubmission ? null : (
                <MarketingToolRunSettings
                  copy={copy.runSettings}
                  locale={locale}
                  referenceImageCount={referenceImageCount}
                  prompt={selectedPrompt ?? availablePrompts[0]}
                  variant="compact"
                />
              )}
              {generateButton}
              {submitDisabledReason ? (
                <p className="text-muted-foreground text-sm leading-6">{submitDisabledReason}</p>
              ) : null}
              {isUploadOnlyTool || isThumbnail || futureArt ? null : (
                <a
                  className="inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-xl border border-border px-5 py-3 font-semibold text-sm"
                  href={fullCanvasUrl}
                  onClick={onOpenCanvas}
                >
                  {copy.openFullCanvas}
                  <ArrowRightIcon className="h-4 w-4 shrink-0" />
                </a>
              )}
            </div>
          </div>
          <div className="min-w-0">
            <MarketingToolResultPanel
              copy={copy}
              emptyPreview={emptyPreview}
              error={error}
              hasActiveTask={hasActiveTask}
              isContinuing={isContinuing}
              modelHref={modelHref}
              onContinue={onContinue}
              pageTitle={page.title}
              presentation="workspace"
              primaryResult={primaryResult}
              resultAspectRatio={resultAspectRatio}
              status={status}
              task={task}
            />
            {onRetryStatus && (
              <div role="status" className="mt-3 flex flex-wrap items-center gap-3 text-sm">
                {isSignedIn ? copy.errors.refreshFailed : accountCopy[locale].historyLogin}
                <Button variant="outline" type="button" onClick={onRetryStatus}>
                  {isSignedIn ? accountCopy[locale].retry : accountCopy[locale].signIn}
                </Button>
              </div>
            )}
            {thumbnailResultAction}
          </div>
        </div>
      </div>
    </section>
  );
}

function AutomaticWatermarkSummary({
  copy,
}: {
  copy: MarketingToolRunnerCopy["automaticWatermark"];
}) {
  return (
    <aside className="grid gap-3" data-testid="automatic-watermark-summary">
      <div className="rounded-[1.1rem] border border-border bg-muted p-4">
        <p className="font-bold text-[0.64rem] text-muted-foreground">{copy.eyebrow}</p>
        <h3 className="mt-2 font-medium text-sm leading-5">{copy.title}</h3>
        <p className="mt-2 text-muted-foreground text-xs leading-5">{copy.shortBody}</p>
      </div>
      <p className="text-muted-foreground text-xs leading-5">{copy.rightsNote}</p>
    </aside>
  );
}

function AutomaticWatermarkPanel({
  copy,
}: {
  copy: MarketingToolRunnerCopy["automaticWatermark"];
}) {
  return (
    <div className="grid gap-5">
      <div>
        <p className="font-bold text-[0.68rem] text-muted-foreground">{copy.eyebrow}</p>
        <h3 className="mt-3 font-semibold text-2xl leading-tight">{copy.title}</h3>
        <p className="mt-3 max-w-2xl text-muted-foreground text-sm leading-6">{copy.body}</p>
      </div>
      <div className="grid gap-3">
        {copy.steps.map((step) => (
          <div
            className="rounded-2xl border border-border/75 bg-background/55 p-4"
            key={step.title}
          >
            <div className="mb-3 flex h-8 w-8 items-center justify-center rounded-full bg-primary/15 text-primary">
              <SparkleIcon className="h-4 w-4" />
            </div>
            <p className="font-medium text-sm">{step.title}</p>
            <p className="mt-2 text-muted-foreground text-xs leading-5">{step.body}</p>
          </div>
        ))}
      </div>
      <p className="rounded-2xl border border-border/75 bg-background/55 p-4 text-muted-foreground text-xs leading-5">
        {copy.hiddenPromptNote}
      </p>
    </div>
  );
}
