import { CdnImage } from "@/components/common/cdn-image";
import type { MarketingPrompt } from "../../data";
import { getPromptAspectRatio } from "../../lib/marketing-tools-api";

type PromptEvidenceCopy = {
  aspectRatio: string;
  eyebrow: string;
  preview: string;
};

type Props = {
  copy: PromptEvidenceCopy;
  prompt: MarketingPrompt | undefined;
};

export function MarketingToolPromptEvidence({ copy, prompt }: Props) {
  if (!prompt) return null;

  return (
    <aside
      className="grid gap-4 border-border border-y py-3 md:grid-cols-[7rem_1fr]"
      data-testid="marketing-tool-prompt-evidence"
    >
      <div
        className="relative overflow-hidden rounded-md border border-border bg-muted"
        style={{ aspectRatio: getPromptAspectRatio(prompt).replace(":", " / ") }}
      >
        <CdnImage
          alt={`${prompt.title} ${copy.preview}`}
          className="h-full w-full object-cover"
          decoding="async"
          loading="lazy"
          src={prompt.thumbnail}
        />
      </div>
      <div className="min-w-0">
        <p className="font-bold text-[0.64rem] text-muted-foreground">{copy.eyebrow}</p>
        <h3 className="mt-1 font-medium text-sm leading-5">{prompt.title}</h3>
        <p className="mt-1 text-muted-foreground text-xs leading-5">{prompt.description}</p>
        <div className="mt-3 flex flex-wrap items-center gap-3 text-xs">
          <span className="rounded-full bg-muted/45 px-2 py-1 text-muted-foreground">
            {copy.aspectRatio}: {getPromptAspectRatio(prompt)}
          </span>
        </div>
      </div>
    </aside>
  );
}
