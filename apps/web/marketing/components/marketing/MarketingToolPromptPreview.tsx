import { CdnImage } from "@/components/common/cdn-image";
import type { MarketingPrompt } from "../../data";
import { getPromptAspectRatio } from "../../lib/marketing-tools-api";
import type { MarketingToolRunnerCopy } from "./marketing-tool-runner-types";

type Props = {
  copy: MarketingToolRunnerCopy["promptEvidence"];
  prompt: MarketingPrompt | undefined;
};

export function MarketingToolPromptPreview({ copy, prompt }: Props) {
  if (!prompt) return null;

  return (
    <aside className="grid gap-3" data-testid="marketing-tool-prompt-preview">
      <div
        className="relative overflow-hidden rounded-[1.1rem] border border-border bg-muted"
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
      <div>
        <p className="font-bold text-[0.64rem] text-muted-foreground">{copy.eyebrow}</p>
        <h3 className="mt-1 font-medium text-sm leading-5">{prompt.title}</h3>
        <p className="mt-1 line-clamp-3 text-muted-foreground text-xs leading-5">
          {prompt.description}
        </p>
        <div className="mt-3 flex flex-wrap items-center gap-2 text-xs">
          <span className="rounded-full bg-background/70 px-2.5 py-1 text-muted-foreground">
            {copy.aspectRatio}: {getPromptAspectRatio(prompt)}
          </span>
        </div>
      </div>
    </aside>
  );
}
