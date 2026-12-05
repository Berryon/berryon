import type { AIModel } from "@repo/shared";
import { useCallback, useEffect, useMemo, useState } from "react";
import { ModelGenerator } from "@/components/public/model-generator";
import { generateMarketingToolImage } from "@/lib/marketing-tool-client";
import {
  applyMarketingTryoutStyle,
  getMarketingTryoutStyle,
  localizeMarketingTryoutStyle,
  type MarketingTryoutStyle,
} from "../../data/marketing-tryout-style";
import type { MarketingModelPage, MarketingPrompt } from "../../data/schemas";
import type { MarketingLocale } from "../../lib/i18n";
import { readStorage, storageKey, writeStorage } from "../../lib/marketing-tools-api";
import { MarketingStylePicker } from "./MarketingStylePicker";
import type { modelGeneratorCopy } from "./marketing-model-generator-copy";

type StyleTryoutCopy = (typeof modelGeneratorCopy)[MarketingLocale];

/**
 * Drop-in marketing tryout: compact style chip + hover preview popover + subject prompt.
 * Later model pages reuse this and only swap modelId / generate / styles / copy.
 */
export function MarketingStyleTryout({
  copy,
  generate = generateMarketingToolImage,
  locale,
  modelId,
  page,
  prompts,
  styles,
  supportedAspectRatios,
}: {
  copy: StyleTryoutCopy;
  generate?: typeof generateMarketingToolImage;
  locale: MarketingLocale;
  modelId: AIModel;
  page: MarketingModelPage;
  prompts: MarketingPrompt[];
  styles: readonly MarketingTryoutStyle[];
  supportedAspectRatios: readonly string[];
}) {
  const selectedStyleKey = useMemo(() => storageKey(page.slug, "selected-style-id"), [page.slug]);
  const [selectedStyleId, setSelectedStyleId] = useState(styles[0]?.id ?? "");
  const pickerItems = useMemo(
    () => styles.map((style) => localizeMarketingTryoutStyle(style, locale)),
    [locale, styles],
  );

  useEffect(() => {
    const savedStyleId = readStorage(selectedStyleKey);
    const next = getMarketingTryoutStyle(styles, savedStyleId);
    if (next) setSelectedStyleId(next.id);
  }, [selectedStyleKey, styles]);

  const handleStyleSelect = (styleId: string) => {
    setSelectedStyleId(styleId);
    writeStorage(selectedStyleKey, styleId);
  };

  const preparePrompt = useCallback(
    (userPrompt: string) =>
      applyMarketingTryoutStyle(
        userPrompt,
        getMarketingTryoutStyle(styles, selectedStyleId),
        `${page.slug}-style`,
      ),
    [page.slug, selectedStyleId, styles],
  );

  return (
    <ModelGenerator
      controls={
        <MarketingStylePicker
          copy={{ stylePreview: copy.stylePreview, styles: copy.styles }}
          onSelect={handleStyleSelect}
          selectedStyleId={selectedStyleId}
          styles={pickerItems}
        />
      }
      generateImage={generate}
      hidePromptExamples
      locale={locale}
      modelId={modelId}
      page={page}
      presentation="pilot"
      preparePrompt={preparePrompt}
      promptHint={copy.subjectHint}
      promptLabel={copy.subject}
      prompts={prompts}
      supportedAspectRatios={supportedAspectRatios}
    />
  );
}
