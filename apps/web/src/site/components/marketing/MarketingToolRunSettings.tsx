import { ArrowRightIcon } from "@phosphor-icons/react";
import { isBillingEnabled } from "@/lib/billing-display";
import type { MarketingPrompt, PromptCategory } from "../../data/schemas";
import { formatQuoteUsd } from "../../lib/format-usd";
import { DEFAULT_LOCALE, getLocalizedPath, type MarketingLocale } from "../../lib/i18n";
import { estimateMarketingToolMicroUsd } from "../../lib/marketing-tools-api";
import { getMarketingModelName, getMarketingModelRoute } from "./marketing-model-routing";

type RunSettingsCopy = {
  canvasBranch: string;
  canvasDepth: string;
  canvasDepthBody: string;
  categoryFit: Record<PromptCategory, string>;
  compatible: string;
  costEstimate: string;
  currentRun: string;
  currentRunValue: string;
  eyebrow: string;
  format: string;
  model: string;
  modelFit: string;
  variants: string;
  viewModel: string;
};

type Props = {
  copy: RunSettingsCopy;
  locale?: MarketingLocale;
  referenceImageCount?: number;
  prompt: MarketingPrompt | undefined;
  variant?: "default" | "compact";
};

export function MarketingToolRunSettings({
  copy,
  locale = DEFAULT_LOCALE,
  prompt,
  referenceImageCount = 0,
  variant = "default",
}: Props) {
  if (!prompt) return null;

  const modelName = getMarketingModelName(prompt.recommendedModel);
  const modelRoute = getMarketingModelRoute(prompt.recommendedModel);
  const modelHref = modelRoute ? getLocalizedPath(modelRoute, locale) : null;
  const aspectRatio = getStringParam(prompt.suggestedParams.aspectRatio) ?? prompt.aspectRatio;
  const outputCount = getNumberParam(prompt.suggestedParams.outputs) ?? 1;
  const primaryCategory = prompt.category[0];
  const estimatedMicroUsd = isBillingEnabled()
    ? estimateMarketingToolMicroUsd(prompt, { referenceImageCount })
    : null;
  const compatibleModels = prompt.compatibleModels
    .filter((modelId) => modelId !== prompt.recommendedModel)
    .map(getMarketingModelName);

  if (variant === "compact") {
    return (
      <div
        className="flex flex-wrap items-center gap-2 text-sm"
        data-testid="marketing-tool-run-settings"
      >
        <span className="rounded-full bg-background/70 px-3 py-2 text-muted-foreground">
          {modelName}
        </span>
        <span className="rounded-full bg-background/70 px-3 py-2 text-muted-foreground">
          {copy.format}: {aspectRatio}
        </span>
        <span className="rounded-full bg-background/70 px-3 py-2 text-muted-foreground">
          {outputCount} {copy.variants}
        </span>
        {estimatedMicroUsd === null ? null : (
          <span className="rounded-full bg-background/70 px-3 py-2 text-muted-foreground">
            {formatQuoteUsd(estimatedMicroUsd)}
          </span>
        )}
        {modelHref ? (
          <a
            className="inline-flex items-center gap-1 rounded-full bg-background/70 px-3 py-2 font-medium text-foreground text-sm transition hover:bg-muted"
            href={modelHref}
          >
            {copy.viewModel}
            <ArrowRightIcon className="h-3.5 w-3.5" />
          </a>
        ) : null}
      </div>
    );
  }

  return (
    <div className="border-border border-y py-3" data-testid="marketing-tool-run-settings">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <p className="font-bold text-[0.68rem] text-muted-foreground">{copy.eyebrow}</p>
        {modelHref ? (
          <a
            className="inline-flex items-center gap-1 text-muted-foreground text-xs transition hover:text-foreground"
            href={modelHref}
          >
            {copy.viewModel}
            <ArrowRightIcon className="h-3.5 w-3.5" />
          </a>
        ) : null}
      </div>

      <dl className="grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
        <div>
          <dt className="text-muted-foreground text-xs">{copy.model}</dt>
          <dd className="mt-1 font-medium text-sm">{modelName}</dd>
        </div>
        <div>
          <dt className="text-muted-foreground text-xs">{copy.format}</dt>
          <dd className="mt-1 font-medium text-sm">{aspectRatio}</dd>
        </div>
        <div>
          <dt className="text-muted-foreground text-xs">{copy.currentRun}</dt>
          <dd className="mt-1 font-medium text-sm">{copy.currentRunValue}</dd>
        </div>
        {estimatedMicroUsd === null ? null : (
          <div>
            <dt className="text-muted-foreground text-xs">{copy.costEstimate}</dt>
            <dd className="mt-1 font-medium text-sm">{formatQuoteUsd(estimatedMicroUsd)}</dd>
          </div>
        )}
      </dl>

      <p className="mt-3 text-muted-foreground text-xs leading-5">
        {copy.canvasBranch}: {outputCount} {copy.variants}
        {compatibleModels.length > 0 ? ` · ${copy.compatible}: ${compatibleModels.join(", ")}` : ""}
      </p>

      <div
        className="mt-3 grid gap-2 border-border border-t pt-3 text-xs leading-5"
        data-testid="marketing-tool-generation-fit"
      >
        <div>
          <p className="font-medium text-foreground">{copy.modelFit}</p>
          <p className="mt-1 text-muted-foreground">{copy.categoryFit[primaryCategory]}</p>
        </div>
        <div>
          <p className="font-medium text-foreground">{copy.canvasDepth}</p>
          <p className="mt-1 text-muted-foreground">{copy.canvasDepthBody}</p>
        </div>
      </div>
    </div>
  );
}

function getStringParam(value: unknown) {
  return typeof value === "string" ? value : null;
}

function getNumberParam(value: unknown) {
  return typeof value === "number" ? value : null;
}
