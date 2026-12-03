import type { KlingLongImageLength, KlingLongImageRole, KlingLongImageSkill } from "@repo/shared";
import { type AIModel, IMAGE_MODEL_REGISTRY } from "@repo/shared";
import type { ReactNode, RefObject } from "react";
import { MarketingSelect } from "@/components/ui/marketing-select";
import type { MarketingToolTask } from "@/lib/marketing-tool-client";
import { MarketingToolPromptVariables } from "../../../marketing/components/marketing/MarketingToolPromptVariables";
import { MarketingToolResultPanel } from "../../../marketing/components/marketing/MarketingToolResultPanel";
import type { modelGeneratorCopy } from "../../../marketing/components/marketing/marketing-model-generator-copy";
import type { componentCopy } from "../../../marketing/data/locales/components";
import type { MarketingModelPage, MarketingPrompt } from "../../../marketing/data/schemas";
import { getLocalizedPath, type MarketingLocale } from "../../../marketing/lib/i18n";
import { getTaskAspectRatio, toCssAspectRatio } from "../../../marketing/lib/marketing-tools-api";
import type { PublicLongImageReference } from "./long-image-public-controls";
import { LongImagePublicControls } from "./long-image-public-controls";
import { PublicModelGeneratorShell } from "./public-model-generator-shell";

type Copy = (typeof modelGeneratorCopy)[MarketingLocale];
type RunnerCopy = (typeof componentCopy)[MarketingLocale]["marketingToolRunner"];
type ToolStatus = "idle" | "submitting" | "polling" | "succeeded" | "failed";

export function ModelGeneratorFrame(props: {
  active: boolean;
  addLongImageFiles: (files: FileList | readonly File[] | null) => void;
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

  const busy = props.active || props.status === "submitting";

  return (
    <PublicModelGeneratorShell
      authModalOpen={props.authModalOpen}
      busy={busy}
      className={
        props.isPilotPresentation
          ? "mx-auto w-full max-w-7xl scroll-mt-8 px-4 py-6 md:px-6 md:py-8"
          : "mx-auto w-full max-w-7xl scroll-mt-8 px-4 py-16 md:px-6"
      }
      consoleLabel={copy.console}
      dataHydrated={props.hydrated}
      dataModel={props.model}
      formMode="button"
      isSignedIn={props.isSignedIn}
      locale={props.locale}
      onAuthenticated={props.handleAuthenticated}
      onAuthOpenChange={props.handleAuthOpenChange}
      onSubmit={props.submitGeneration}
      previewPanel={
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
      }
      sectionRef={props.runnerRef}
      showSubmitIcon
      submitDisabled={!props.canSubmit || props.sessionPending}
      submitLabel={props.isSignedIn ? copy.generate : copy.signIn}
      title={page.title}
    >
      {props.availableModels.length > 1 ? (
        <label className="mt-5 grid gap-2 text-sm" htmlFor={`${page.slug}-model`}>
          {copy.model}
          <MarketingSelect
            disabled={busy}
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
          disabled={busy}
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
    </PublicModelGeneratorShell>
  );
}
