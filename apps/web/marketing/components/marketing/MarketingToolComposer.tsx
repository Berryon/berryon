import {
  ArrowRightIcon,
  ImageSquareIcon,
  SparkleIcon,
  SpinnerGapIcon,
} from "@phosphor-icons/react";
import type { AIModel } from "@repo/shared";
import type { ReactNode, RefObject } from "react";
import type { MarketingPrompt, MarketingToolPage } from "../../data";
import { isFixedStyleMarketingTool } from "../../data/internal-tool-prompts";
import type { MarketingLocale } from "../../lib/i18n";
import {
  estimateMarketingToolCredits,
  type MarketingToolTaskSummary,
} from "../../lib/marketing-tools-api";
import { MarketingToolPromptPanel } from "./MarketingToolPromptPanel";
import { MarketingToolPromptPreview } from "./MarketingToolPromptPreview";
import { MarketingToolReferenceUpload } from "./MarketingToolReferenceUpload";
import { MarketingToolResultPanel } from "./MarketingToolResultPanel";
import { MarketingToolRunSettings } from "./MarketingToolRunSettings";
import type { ReferenceImageState } from "./marketing-tool-reference-image";
import type { MarketingToolRunnerCopy } from "./marketing-tool-runner-types";

type ToolStatus = "idle" | "submitting" | "polling" | "succeeded" | "failed";
type PrimaryResult = NonNullable<MarketingToolTaskSummary["results"]>[number] | null;

type Props = {
  thumbnailControls?: ReactNode;
  thumbnailCost?: ReactNode;
  thumbnailResultAction?: ReactNode;
  availablePrompts: MarketingPrompt[];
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
  onModelChange?: (model: AIModel) => void;
  onPromptChange: (prompt: string) => void;
  onPromptSelectChange: (slug: string) => void;
  onReferenceFileChange: (file: File | null) => void;
  onSubmit: () => void;
  page: MarketingToolPage;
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
  showResultPanel: boolean;
  status: ToolStatus;
  submitDisabledReason: string | null;
  task: MarketingToolTaskSummary | null;
  titleLevel: "h1" | "h2";
  unresolvedPromptVariables: string[];
};

export function MarketingToolComposer({
  thumbnailControls,
  thumbnailCost,
  thumbnailResultAction,
  availablePrompts,
  canSubmit,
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
  showResultPanel,
  status,
  submitDisabledReason,
  task,
  titleLevel,
  unresolvedPromptVariables,
}: Props) {
  const TitleTag = titleLevel;
  const isThumbnail = page.slug === "ai-thumbnail-generator";
  const isCharacterSheet = page.slug === "ai-character-sheet-generator";
  const isClumsyScribble = page.slug === "clumsy-scribble-generator";
  const isFixedStyleTool = isFixedStyleMarketingTool(page.slug);
  const isUploadOnlyTool = isFixedStyleTool || isCharacterSheet;
  const estimatedCredits = estimateMarketingToolCredits(selectedPrompt);
  const showAutomaticWatermarkSummary = !isClumsyScribble && isAutomaticWatermarkTool;
  const showPromptPreview =
    !isClumsyScribble && !isAutomaticWatermarkTool && !isThumbnail && page.slug !== "ai-age-filter";
  let generateLabel: string = copy.signInToGenerate;
  if (isSignedIn) {
    generateLabel = isFixedStyleTool ? copy.fixedStyle.generate : copy.generateResult;
  }
  const generateButtonShape = presentation === "model" ? "w-full rounded-xl" : "rounded-full";

  const generateButton = (
    <button
      className={`inline-flex h-11 items-center justify-center gap-2 bg-primary px-5 font-semibold text-primary-foreground text-sm disabled:cursor-not-allowed disabled:opacity-60 ${
        isUploadOnlyTool ? "w-full max-w-md" : ""
      } ${generateButtonShape}`}
      disabled={!canSubmit || sessionPending}
      onClick={onSubmit}
      type="button"
    >
      {status === "submitting" || hasActiveTask ? (
        <SpinnerGapIcon className="h-4 w-4 animate-spin" />
      ) : (
        <SparkleIcon className="h-4 w-4" />
      )}
      {generateLabel}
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
        className={`mx-auto rounded-[1.75rem] border border-border/75 bg-card/45 p-4 ${isLogoGenerator || isThumbnail ? "shadow-sm" : "shadow-[0_28px_110px_rgba(0,0,0,0.28)]"} ${
          isClumsyScribble || isCharacterSheet ? "max-w-4xl" : "max-w-6xl"
        } ${showHeader ? "mt-10" : ""}`}
        data-testid="tool-workspace-preview"
      >
        {presentation === "model" ? (
          <div
            className="grid gap-4 lg:grid-cols-[22rem_1fr]"
            data-presentation="model"
            data-testid="marketing-tool-composer"
          >
            <div className="flex min-w-0 flex-col rounded-[1.35rem] bg-background/70 p-5">
              <p className="font-bold text-[0.68rem] text-muted-foreground tracking-[0.18em]">
                {page.primaryKeyword}
              </p>
              <h2 className="mt-2 font-serif text-3xl leading-tight">{page.title}</h2>
              {needsReferenceImage ? (
                <div className="mt-5">
                  <div className="mb-3 flex items-center gap-2 text-muted-foreground text-sm">
                    <ImageSquareIcon className="h-4 w-4" />
                    {copy.referenceUpload.title}
                  </div>
                  <MarketingToolReferenceUpload
                    copy={copy.referenceUpload}
                    error={referenceImageError}
                    fileName={referenceImage?.fileName ?? null}
                    onFileChange={onReferenceFileChange}
                    previewUrl={referenceImage?.previewUrl ?? null}
                  />
                </div>
              ) : null}
              <div className="mt-5">
                <MarketingToolPromptPanel
                  copy={copy}
                  locale={locale}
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
                  variant="model"
                />
              </div>
              <div className="mt-5">
                <MarketingToolRunSettings
                  copy={copy.runSettings}
                  locale={locale}
                  prompt={selectedPrompt ?? availablePrompts[0]}
                  variant="compact"
                />
              </div>
              <a
                className="mt-4 inline-flex h-11 items-center justify-center gap-2 rounded-xl border border-border px-5 font-semibold text-sm"
                href={fullCanvasUrl}
                onClick={onOpenCanvas}
              >
                {copy.openFullCanvas}
                <ArrowRightIcon className="h-4 w-4" />
              </a>
              <div className="mt-3">{generateButton}</div>
              {submitDisabledReason ? (
                <p className="mt-3 text-muted-foreground text-sm leading-6">
                  {submitDisabledReason}
                </p>
              ) : null}
            </div>

            <MarketingToolResultPanel
              copy={copy}
              emptyPreview={
                selectedPrompt
                  ? { alt: selectedPrompt.title, src: selectedPrompt.thumbnail }
                  : undefined
              }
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
          </div>
        ) : isUploadOnlyTool ? (
          <div
            className={showResultPanel ? "grid gap-4 lg:grid-cols-2" : "mx-auto max-w-2xl"}
            data-testid="marketing-tool-composer"
          >
            <div
              className="rounded-[1.35rem] bg-background/35 p-4"
              data-testid="marketing-tool-reference-column"
            >
              <div className="mb-4 flex items-center gap-2 text-muted-foreground text-sm">
                <ImageSquareIcon className="h-4 w-4" />
                {isFixedStyleTool ? copy.fixedStyle.source : copy.referenceUpload.title}
              </div>
              <MarketingToolReferenceUpload
                copy={copy.referenceUpload}
                error={referenceImageError}
                fileName={referenceImage?.fileName ?? null}
                onFileChange={onReferenceFileChange}
                previewUrl={referenceImage?.previewUrl ?? null}
                size={showResultPanel ? "comparison" : "large"}
              />
            </div>

            {showResultPanel ? (
              <div className="rounded-[1.35rem] bg-background/35 p-4">
                <MarketingToolResultPanel
                  copy={copy}
                  error={error}
                  hasActiveTask={hasActiveTask}
                  isContinuing={isContinuing}
                  modelHref={modelHref}
                  onContinue={onContinue}
                  pageTitle={page.title}
                  primaryResult={primaryResult}
                  resultAspectRatio={resultAspectRatio}
                  status={status}
                  task={task}
                />
              </div>
            ) : null}
          </div>
        ) : (
          <div
            className={isClumsyScribble ? "grid" : "grid gap-4 lg:grid-cols-[18rem_1fr]"}
            data-testid="marketing-tool-composer"
          >
            <div
              className={`rounded-[1.35rem] bg-background/35 p-4 ${isLogoGenerator ? "hidden lg:block" : ""}`}
              data-testid="marketing-tool-reference-column"
            >
              <div>
                {isClumsyScribble ? null : (
                  <div className="mb-4 flex items-center gap-2 text-muted-foreground text-sm">
                    <ImageSquareIcon className="h-4 w-4" />
                    {needsReferenceImage ? null : copy.promptEvidence.eyebrow}
                  </div>
                )}
                {needsReferenceImage ? (
                  <MarketingToolReferenceUpload
                    copy={copy.referenceUpload}
                    error={referenceImageError}
                    fileName={referenceImage?.fileName ?? null}
                    onFileChange={onReferenceFileChange}
                    previewUrl={referenceImage?.previewUrl ?? null}
                    size="large"
                  />
                ) : null}
              </div>
              {showAutomaticWatermarkSummary ? (
                <div className="mt-4 border-border/75 border-t pt-4">
                  <AutomaticWatermarkSummary copy={copy.automaticWatermark} />
                </div>
              ) : null}
              {showPromptPreview ? (
                <div className={needsReferenceImage ? "mt-4 border-border/75 border-t pt-4" : ""}>
                  <MarketingToolPromptPreview copy={copy.promptEvidence} prompt={selectedPrompt} />
                </div>
              ) : null}
            </div>

            {isClumsyScribble ? null : (
              <div className="rounded-[1.35rem] bg-background/35 p-4">
                {thumbnailControls}
                {!isThumbnail &&
                  (isAutomaticWatermarkTool ? (
                    <AutomaticWatermarkPanel copy={copy.automaticWatermark} />
                  ) : (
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
                      variant="composer"
                    />
                  ))}
              </div>
            )}
          </div>
        )}

        {presentation !== "model" ? (
          <div
            className={
              isUploadOnlyTool
                ? "mt-4 flex flex-col items-center gap-3 border-border/75 border-t pt-4"
                : "mt-4 flex flex-col gap-4 border-border/75 border-t pt-4 lg:flex-row lg:items-center lg:justify-between"
            }
          >
            {thumbnailCost}
            {isUploadOnlyTool && estimatedCredits !== null ? (
              <p
                className="text-sm text-muted-foreground"
                data-testid="marketing-tool-credit-estimate"
              >
                {copy.runSettings.creditsEstimate}: {estimatedCredits}{" "}
                {copy.runSettings.creditsSuffix}
              </p>
            ) : null}
            {isUploadOnlyTool || isThumbnail ? null : (
              <MarketingToolRunSettings
                copy={copy.runSettings}
                locale={locale}
                prompt={selectedPrompt}
                variant="compact"
              />
            )}
            <div
              className={
                isUploadOnlyTool
                  ? "flex w-full justify-center"
                  : "flex flex-col gap-3 sm:flex-row sm:items-center"
              }
            >
              {isUploadOnlyTool || isThumbnail ? null : (
                <a
                  className="inline-flex h-11 items-center justify-center gap-2 rounded-full border border-border px-5 font-semibold text-sm"
                  href={fullCanvasUrl}
                  onClick={onOpenCanvas}
                >
                  {copy.openFullCanvas}
                  <ArrowRightIcon className="h-4 w-4" />
                </a>
              )}
              {generateButton}
            </div>
          </div>
        ) : null}

        {presentation !== "model" && submitDisabledReason ? (
          <p className="mt-3 text-muted-foreground text-sm leading-6">{submitDisabledReason}</p>
        ) : null}

        {presentation !== "model" && showResultPanel && !isUploadOnlyTool ? (
          <div
            className={`mt-5 border-border/75 border-t pt-5 ${isThumbnail ? "[&_[data-testid=marketing-tool-result-frame]]:max-h-128 [&_img]:object-contain" : ""}`}
          >
            <MarketingToolResultPanel
              copy={copy}
              error={error}
              hasActiveTask={hasActiveTask}
              isContinuing={isContinuing}
              modelHref={modelHref}
              onContinue={onContinue}
              pageTitle={page.title}
              primaryResult={primaryResult}
              resultAspectRatio={resultAspectRatio}
              status={status}
              task={task}
            />
            {thumbnailResultAction}
          </div>
        ) : null}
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
    <div className="flex h-full min-h-72 flex-col justify-between gap-5">
      <div>
        <p className="font-bold text-[0.68rem] text-muted-foreground">{copy.eyebrow}</p>
        <h3 className="mt-3 font-semibold text-2xl leading-tight">{copy.title}</h3>
        <p className="mt-3 max-w-2xl text-muted-foreground text-sm leading-6">{copy.body}</p>
      </div>
      <div className="grid gap-3 md:grid-cols-3">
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
