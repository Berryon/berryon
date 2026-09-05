import type { RefObject } from "react";
import type { MarketingPrompt } from "../../data";
import type { MarketingLocale } from "../../lib/i18n";
import { MarketingToolPromptEvidence } from "./MarketingToolPromptEvidence";
import { MarketingToolPromptVariables } from "./MarketingToolPromptVariables";
import { MarketingToolRunSettings } from "./MarketingToolRunSettings";
import type { MarketingToolRunnerCopy } from "./marketing-tool-runner-types";

type Props = {
  copy: MarketingToolRunnerCopy;
  locale: MarketingLocale;
  mode?: "logo-style" | "prompt";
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
  variant?: "default" | "composer";
  unresolvedVariables: string[];
};

export function MarketingToolPromptPanel({
  copy,
  locale,
  mode = "prompt",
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

  return (
    <div className={isComposer ? "flex h-full flex-col gap-3" : "grid gap-3"}>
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

      {!usesLogoStyle && !showEvidence ? (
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

      <label className="font-medium text-sm" htmlFor={`${pageSlug}-prompt`}>
        {promptLabel}
      </label>
      <textarea
        className={
          isComposer
            ? "min-h-72 flex-1 resize-none rounded-[1.25rem] border border-input bg-background/70 p-5 text-sm leading-6 outline-hidden transition focus:border-foreground/50"
            : "min-h-56 w-full resize-none rounded-xl border border-input bg-background/70 p-4 text-sm leading-6"
        }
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
