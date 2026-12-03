import { Sparkle } from "@phosphor-icons/react";
import type { KlingLongImageLength, KlingLongImageRole, KlingLongImageSkill } from "@repo/shared";
import { type AIModel, IMAGE_MODEL_REGISTRY } from "@repo/shared";
import type { ReactNode, RefObject } from "react";
import { BerryonLoader } from "@/components/common/berryon-loader";
import { MarketingSelect } from "@/components/ui/marketing-select";
import type { MarketingToolTask } from "@/lib/marketing-tool-client";
import { MarketingAuthModal } from "../../../marketing/components/marketing/MarketingAuthModal";
import { MarketingToolPromptVariables } from "../../../marketing/components/marketing/MarketingToolPromptVariables";
import { MarketingToolResultPanel } from "../../../marketing/components/marketing/MarketingToolResultPanel";
import type { modelGeneratorCopy } from "../../../marketing/components/marketing/marketing-model-generator-copy";
import { componentCopy } from "../../../marketing/data/locales/components";
import type { MarketingModelPage, MarketingPrompt } from "../../../marketing/data/schemas";
import { getLocalizedPath, type MarketingLocale } from "../../../marketing/lib/i18n";
import { getTaskAspectRatio, toCssAspectRatio } from "../../../marketing/lib/marketing-tools-api";
import type { PublicLongImageReference } from "./long-image-public-controls";
import { LongImagePublicControls } from "./long-image-public-controls";

type Copy = (typeof modelGeneratorCopy)[MarketingLocale];
type RunnerCopy = (typeof componentCopy)[MarketingLocale]["marketingToolRunner"];
type ToolStatus = "idle" | "submitting" | "polling" | "succeeded" | "failed";

export function ModelGeneratorFrame(props: {
  active: boolean;
  addLongImageFiles: (files: FileList | null) => void;
  applyModelSelection: (modelId: AIModel, prompt?: MarketingPrompt) => void;
  aspectAndCredits: ReactNode;
  aspectRatio: string;
  authModalOpen: boolean;
  availableModels: readonly AIModel[];
  canSubmit: boolean;
  changeLongImageSkill: (skill: KlingLongImageSkill) => void;
  controls?: ReactNode;
  copy: Copy;
  deleteLongImageReference: (id: string) => void;
  error: string | null;
  handleAuthenticated: () => Promise<void>;
  handleAuthOpenChange: (open: boolean) => void;
  handleContinue: () => void;
  handlePromptSelect: (slug: string) => void;
  hidePromptExamples: boolean;
  hydrated: boolean;
  isContinuing: boolean;
  isLongImage: boolean;
  isPilotPresentation: boolean;
  isSignedIn: boolean;
  locale: MarketingLocale;
  longImageLength: KlingLongImageLength;
  longImageReferenceError: string | null;
  longImageReferences: readonly PublicLongImageReference[];
  longImageRole: KlingLongImageRole;
  longImageSkill: KlingLongImageSkill;
  model: AIModel;
  page: Pick<MarketingModelPage, "modelId" | "route" | "slug" | "title">;
  preview?: { alt: string; src: string };
  primaryResult: Parameters<typeof MarketingToolResultPanel>[0]["primaryResult"];
  prompt: string;
  promptHint?: string;
  promptLabel?: string;
  promptMaxLength?: number;
  promptMinLength: number;
  promptTextareaRef: RefObject<HTMLTextAreaElement | null>;
  prompts: MarketingPrompt[];
  runnerCopy: RunnerCopy;
  runnerRef: RefObject<HTMLElement | null>;
  selectedPrompt?: MarketingPrompt;
  selectedPromptSlug: string;
  sessionPending: boolean;
  setLongImageLength: (length: KlingLongImageLength) => void;
  setLongImageRole: (role: KlingLongImageRole) => void;
  setPrompt: (prompt: string) => void;
  status: ToolStatus;
  submitGeneration: () => Promise<void>;
  task: MarketingToolTask | null;
  unresolvedVariables: string[];
}) {
  const { copy, page, runnerCopy } = props;
  const configuredSelectedPrompt =
    props.selectedPrompt && props.prompts.some((item) => item.slug === props.selectedPrompt?.slug)
      ? props.selectedPrompt
      : undefined;
  let emptyPreview = props.preview;
  if (props.isLongImage) emptyPreview = undefined;
  else if (!props.hidePromptExamples) {
    emptyPreview = configuredSelectedPrompt
      ? { alt: configuredSelectedPrompt.title, src: configuredSelectedPrompt.thumbnail }
      : undefined;
  }

  return (
    <section
      className={
        props.isPilotPresentation
          ? "mx-auto w-full max-w-7xl scroll-mt-8 px-4 py-6 md:px-6 md:py-8"
          : "mx-auto w-full max-w-7xl scroll-mt-8 px-4 py-16 md:px-6"
      }
      data-hydrated={props.hydrated ? "true" : "false"}
      data-model={props.model}
      data-testid="model-generator"
      id="model-generator"
      ref={props.runnerRef}
    >
      <div className="public-tool-workbench overflow-hidden rounded-[1.75rem] border border-border/75 bg-card/45 p-4 shadow-[0_28px_110px_rgba(0,0,0,0.12)]">
        <div className="public-tool-grid">
          <div className="flex min-w-0 flex-col rounded-[1.35rem] bg-background/70 p-5">
            <p className="font-bold text-[0.68rem] text-muted-foreground tracking-[0.18em]">
              {copy.console}
            </p>
            <h2 className="mt-2 font-serif text-3xl leading-tight">{page.title}</h2>
            {props.availableModels.length > 1 ? (
              <label className="mt-5 grid gap-2 text-sm" htmlFor={`${page.slug}-model`}>
                {copy.model}
                <MarketingSelect
                  disabled={props.active || props.status === "submitting"}
                  id={`${page.slug}-model`}
                  onValueChange={(value) => {
                    props.applyModelSelection(value as AIModel, props.selectedPrompt);
                  }}
                  options={props.availableModels.map((modelId) => ({
                    label: IMAGE_MODEL_REGISTRY[modelId].name,
                    value: modelId,
                  }))}
                  value={props.model}
                />
              </label>
            ) : null}
            {props.controls ? <div className="mt-5">{props.controls}</div> : null}
            <label className="mt-5 font-medium text-sm" htmlFor={`${page.slug}-prompt`}>
              {props.promptLabel ?? copy.prompt}
            </label>
            {props.promptHint ? (
              <p className="mt-1.5 text-muted-foreground text-xs leading-5">{props.promptHint}</p>
            ) : null}
            <textarea
              className="public-tool-textarea mt-2 w-full rounded-xl border border-input bg-background p-4 text-sm leading-6"
              id={`${page.slug}-prompt`}
              maxLength={props.promptMaxLength}
              minLength={props.promptMinLength}
              onChange={(event) => props.setPrompt(event.currentTarget.value)}
              ref={props.promptTextareaRef}
              value={props.prompt}
            />
            {!props.hidePromptExamples && props.prompts.length > 1 ? (
              <div className="mt-3 flex flex-wrap gap-2">
                {props.prompts.map((item) => (
                  <button
                    className={
                      item.slug === props.selectedPromptSlug
                        ? "rounded-full bg-primary px-3 py-1.5 text-left text-primary-foreground text-xs"
                        : "rounded-full border border-border px-3 py-1.5 text-left text-xs hover:bg-muted"
                    }
                    key={item.slug}
                    onClick={() => props.handlePromptSelect(item.slug)}
                    type="button"
                  >
                    {item.title}
                  </button>
                ))}
              </div>
            ) : null}
            {!props.hidePromptExamples && props.selectedPrompt ? (
              <div className="mt-3">
                <MarketingToolPromptVariables
                  copy={runnerCopy.promptVariables}
                  key={props.selectedPrompt.slug}
                  onPromptChange={props.setPrompt}
                  pageSlug={page.slug}
                  prompt={props.selectedPrompt}
                />
              </div>
            ) : null}
            {props.unresolvedVariables.length > 0 ? (
              <p className="mt-3 text-muted-foreground text-xs leading-5">
                {runnerCopy.fillVariablesToGenerate}: {props.unresolvedVariables.join(", ")}
              </p>
            ) : null}
            {props.isLongImage && copy.longImage ? (
              <LongImagePublicControls
                copy={copy.longImage}
                disabled={props.active || props.status === "submitting"}
                length={props.longImageLength}
                locale={props.locale}
                maxReferences={props.longImageSkill === "ecommerce" ? 3 : 2}
                onAddFiles={(files) => void props.addLongImageFiles(files)}
                onLength={props.setLongImageLength}
                onRemove={props.deleteLongImageReference}
                onRole={props.setLongImageRole}
                onSkill={props.changeLongImageSkill}
                referenceError={props.longImageReferenceError}
                references={props.longImageReferences}
                role={props.longImageRole}
                skill={props.longImageSkill}
              />
            ) : null}
            <div className="mt-5">{props.aspectAndCredits}</div>
            <button
              className="mt-5 inline-flex h-12 items-center justify-center gap-2 rounded-xl bg-primary px-6 font-semibold text-primary-foreground text-sm disabled:cursor-not-allowed disabled:opacity-60"
              data-testid="model-generator-submit"
              disabled={!props.canSubmit || props.sessionPending}
              onClick={() => void props.submitGeneration()}
              type="button"
            >
              {props.active || props.status === "submitting" ? (
                <BerryonLoader size="inline" />
              ) : (
                <Sparkle className="h-4 w-4" />
              )}
              {props.isSignedIn ? copy.generate : copy.signIn}
            </button>
          </div>
          <div className="min-w-0">
            <MarketingToolResultPanel
              copy={runnerCopy}
              emptyPreview={emptyPreview}
              error={props.error}
              hasActiveTask={props.active}
              isContinuing={props.isContinuing}
              modelHref={getLocalizedPath(page.route, props.locale)}
              onContinue={props.handleContinue}
              pageTitle={page.title}
              presentation="workspace"
              primaryResult={props.primaryResult}
              resultAspectRatio={toCssAspectRatio(
                props.isLongImage ? "1:1" : (getTaskAspectRatio(props.task) ?? props.aspectRatio),
              )}
              resultLayout={props.isLongImage ? "scroll" : "contain"}
              status={props.status}
              task={props.task}
            />
          </div>
        </div>
      </div>
      <MarketingAuthModal
        copy={componentCopy[props.locale].marketingToolRunner.auth}
        onAuthenticated={props.handleAuthenticated}
        onOpenChange={props.handleAuthOpenChange}
        open={props.authModalOpen && !props.isSignedIn}
      />
    </section>
  );
}
