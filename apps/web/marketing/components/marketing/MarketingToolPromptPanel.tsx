import { type AIModel, LOGO_MODELS } from "@repo/shared";
import type { RefObject } from "react";
import { CdnImage } from "@/components/common/cdn-image";
import { Button } from "@/components/ui/button";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import type { MarketingPrompt } from "../../data";
import { logoExamples } from "../../data/logo-styles";
import type { MarketingLocale } from "../../lib/i18n";
import { MarketingToolPromptEvidence } from "./MarketingToolPromptEvidence";
import { MarketingToolPromptVariables } from "./MarketingToolPromptVariables";
import { MarketingToolRunSettings } from "./MarketingToolRunSettings";
import { getMarketingModelName } from "./marketing-model-routing";
import type { MarketingToolRunnerCopy } from "./marketing-tool-runner-types";

type Props = {
  copy: MarketingToolRunnerCopy;
  locale: MarketingLocale;
  mode?: "logo-style" | "prompt";
  onModelChange?: (model: AIModel) => void;
  onPromptChange: (prompt: string) => void;
  onPromptSelectChange: (slug: string) => void;
  pageSlug: string;
  prompt: string;
  promptTextareaRef: RefObject<HTMLTextAreaElement | null>;
  prompts: MarketingPrompt[];
  selectedPrompt: MarketingPrompt | undefined;
  selectedPromptSlug: string;
  showEvidence?: boolean;
  showRunSettings?: boolean;
  variant?: "default" | "composer" | "model";
  unresolvedVariables: string[];
};

export function MarketingToolPromptPanel({
  copy,
  locale,
  mode = "prompt",
  onModelChange,
  onPromptChange,
  onPromptSelectChange,
  pageSlug,
  prompt,
  promptTextareaRef,
  prompts,
  selectedPrompt,
  selectedPromptSlug,
  showEvidence = true,
  showRunSettings = true,
  variant = "default",
  unresolvedVariables,
}: Props) {
  const usesLogoStyle = mode === "logo-style";
  const selectorLabel = usesLogoStyle ? copy.logoStyle.style : copy.preset;
  const promptLabel = usesLogoStyle ? copy.logoStyle.brief : copy.prompt;
  const isComposer = variant === "composer";
  const isModel = variant === "model";
  let textareaClass =
    "min-h-56 w-full resize-none rounded-xl border border-input bg-background/70 p-4 text-sm leading-6";
  if (isComposer) {
    textareaClass = `${usesLogoStyle ? "min-h-44" : "min-h-72"} flex-1 resize-none rounded-[1.25rem] border border-input bg-background/70 p-5 text-sm leading-6 outline-hidden transition focus:border-foreground/50`;
  }
  if (isModel) {
    textareaClass =
      "min-h-44 w-full resize-y rounded-xl border border-input bg-background p-4 text-sm leading-6";
  }

  return (
    <div className={isComposer ? "flex h-full flex-col gap-3" : "grid gap-3"}>
      {usesLogoStyle ? (
        <fieldset>
          <legend className="mb-3 font-medium text-sm">{selectorLabel}</legend>
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
            {prompts.map((item) => (
              <button
                type="button"
                key={item.slug}
                aria-pressed={item.slug === selectedPromptSlug}
                onClick={() => onPromptSelectChange(item.slug)}
                className="overflow-hidden rounded-xl border border-border bg-background text-left transition-colors aria-pressed:border-foreground aria-pressed:ring-1 aria-pressed:ring-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
              >
                <CdnImage
                  src={item.thumbnail}
                  alt=""
                  className="aspect-square w-full object-contain"
                  width={400}
                  height={400}
                  loading="lazy"
                />
                <span className="block truncate px-2 py-2 text-xs" title={item.title}>
                  {item.title}
                </span>
              </button>
            ))}
          </div>
        </fieldset>
      ) : isModel || pageSlug === "ai-age-filter" ? null : (
        <>
          <label className="font-medium text-sm" htmlFor={`${pageSlug}-preset`}>
            {selectorLabel}
          </label>
          <select
            className="h-10 w-full rounded-full border border-input bg-background/80 px-3 text-sm"
            id={`${pageSlug}-preset`}
            onChange={(event) => onPromptSelectChange(event.currentTarget.value)}
            value={selectedPromptSlug}
          >
            {prompts.map((item) => (
              <option key={item.slug} value={item.slug}>
                {item.title}
              </option>
            ))}
          </select>
        </>
      )}
      {usesLogoStyle && onModelChange ? (
        <div className="grid gap-2">
          <label htmlFor={`${pageSlug}-model`} className="font-medium text-sm">
            {copy.runSettings.model}
          </label>
          <Select
            value={selectedPrompt?.recommendedModel}
            onValueChange={(value) => {
              if (LOGO_MODELS.some((model) => model === value)) onModelChange(value as AIModel);
            }}
          >
            <SelectTrigger id={`${pageSlug}-model`} className="bg-background">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {LOGO_MODELS.map((model) => (
                <SelectItem key={model} value={model}>
                  {getMarketingModelName(model)}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      ) : null}

      {usesLogoStyle ? (
        <p className="border-border border-y py-3 text-muted-foreground text-sm leading-6">
          {selectedPrompt?.description} {copy.logoStyle.hiddenPromptNote}
        </p>
      ) : null}
      {!usesLogoStyle && showEvidence ? (
        <MarketingToolPromptEvidence copy={copy.promptEvidence} prompt={selectedPrompt} />
      ) : null}

      {showRunSettings ? (
        <MarketingToolRunSettings copy={copy.runSettings} locale={locale} prompt={selectedPrompt} />
      ) : null}

      {!usesLogoStyle && !showEvidence && !isModel ? (
        <p className="text-muted-foreground text-sm leading-6">{selectedPrompt?.description}</p>
      ) : null}

      {usesLogoStyle ? null : (
        <MarketingToolPromptVariables
          copy={copy.promptVariables}
          key={selectedPrompt?.slug}
          onPromptChange={onPromptChange}
          pageSlug={pageSlug}
          prompt={selectedPrompt}
        />
      )}

      <div className="flex items-center justify-between gap-3">
        <label className="font-medium text-sm" htmlFor={`${pageSlug}-prompt`}>
          {promptLabel}
        </label>
        {usesLogoStyle ? (
          <Button
            type="button"
            size="sm"
            variant="ghost"
            onClick={() => {
              const example = logoExamples.find((item) => item.slug === selectedPromptSlug);
              if (example) onPromptChange(example.brief);
            }}
          >
            {copy.logoStyle.useExample}
          </Button>
        ) : null}
      </div>
      <textarea
        className={textareaClass}
        id={`${pageSlug}-prompt`}
        onChange={(event) => onPromptChange(event.currentTarget.value)}
        placeholder={usesLogoStyle ? copy.logoStyle.placeholder : undefined}
        ref={promptTextareaRef}
        value={prompt}
      />
      {unresolvedVariables.length > 0 ? (
        <p className="text-muted-foreground text-xs leading-5">
          {copy.fillVariablesToGenerate}: {unresolvedVariables.join(", ")}
        </p>
      ) : null}
    </div>
  );
}
