import { ClockCounterClockwise, Sparkle } from "@phosphor-icons/react";
import { useEffect, useMemo, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { CdnImage } from "@/components/common/cdn-image";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { normalizeLanguage } from "@/i18n/language";
import { cn } from "@/lib/utils";
import { BeforeAfterMaker } from "../../../marketing/components/marketing/BeforeAfterMaker";
import { FixedImageOperationTool } from "../../../marketing/components/marketing/FixedImageOperationTool";
import { MarketingToolRunner } from "../../../marketing/components/marketing/MarketingToolRunner";
import { SocialImagePacks } from "../../../marketing/components/marketing/SocialImagePacks";
import { getInternalToolPrompts } from "../../../marketing/data/internal-tool-prompts";
import { accountCopy } from "../../../marketing/data/locales/account";
import { beforeAfterCopy } from "../../../marketing/data/locales/before-after";
import { getLocalizedToolPages } from "../../../marketing/data/tools";
import { GenerationsDialog } from "./generations-dialog";
import {
  getHomeToolBySlug,
  HOME_TOOL_CATALOG,
  type HomeToolSlug,
  isLocalBrowserToolSlug,
} from "./home-tool-catalog";
import { LocalImageToolStudio } from "./local-image-tool-studio";

type Props = {
  owner: string;
  view: HomeToolSlug | "history" | null;
  setView: (view: HomeToolSlug | "history" | null) => void;
  restoreFocus: () => void;
};

function SocialSizeGuideBanner() {
  const { t } = useTranslation("app", { keyPrefix: "homeTools" });
  const steps = t("stage.socialGuideSteps", { returnObjects: true }) as string[];

  return (
    <div className="mb-5 grid gap-4 rounded-2xl border border-border/70 bg-muted/25 p-4 md:grid-cols-[minmax(0,1fr)_auto] md:items-center">
      <div className="min-w-0">
        <div className="flex items-center gap-1.5 text-xs font-semibold text-foreground">
          <Sparkle size={13} weight="fill" className="text-emerald-500" aria-hidden={true} />
          <span>{t("stage.socialGuideCaption")}</span>
        </div>
        {Array.isArray(steps) && (
          <ol className="mt-2.5 flex flex-wrap gap-2">
            {steps.map((step, index) => (
              <li
                key={step}
                className="rounded-lg border border-border/60 bg-background/80 px-2.5 py-1 text-[11.5px] text-muted-foreground"
              >
                <span className="mr-1 font-mono font-semibold text-foreground">{index + 1}.</span>
                {step}
              </li>
            ))}
          </ol>
        )}
      </div>
      <div aria-hidden={true} className="flex items-end gap-2">
        {[
          { ratio: "3:4", sizeClass: "h-14 w-11" },
          { ratio: "4:5", sizeClass: "h-14 w-11" },
          { ratio: "1:1", sizeClass: "h-12 w-12" },
          { ratio: "9:16", sizeClass: "h-16 w-9" },
        ].map(({ ratio, sizeClass }) => (
          <div key={ratio} className="flex flex-col items-center gap-1">
            <div
              className={cn(
                "overflow-hidden rounded-md border border-border/80 bg-card shadow-2xs",
                sizeClass,
              )}
            >
              <CdnImage
                src="/home-proof/sneakers.webp"
                alt=""
                loading="eager"
                decoding="async"
                className="h-full w-full object-cover"
              />
            </div>
            <span className="font-mono text-[10px] text-muted-foreground">{ratio}</span>
          </div>
        ))}
      </div>
    </div>
  );
}

export default function ToolDialog({ owner, view, setView, restoreFocus }: Props) {
  const { t, i18n } = useTranslation("app", { keyPrefix: "homeTools" });
  const locale = normalizeLanguage(i18n.resolvedLanguage);
  const aiPages = useMemo(() => {
    const pages = getLocalizedToolPages(locale);
    return HOME_TOOL_CATALOG.filter((item) => item.kind === "ai").map((item) => {
      const title = t(item.slug);
      if (item.slug === "ai-background-changer") {
        return {
          slug: item.slug,
          title,
          description: title,
          primaryKeyword: title,
          requiresReferenceImage: true,
        };
      }
      const page = pages.find((entry) => entry.slug === item.slug);
      if (!page) throw new Error(`Missing home tool: ${item.slug}`);
      return { ...page, title };
    });
  }, [locale, t]);

  const [container, setContainer] = useState<HTMLDivElement | null>(null);
  // Keep visited AI runners alive for this account so closing mid-task preserves polling.
  const [visitedAi, setVisitedAi] = useState<HomeToolSlug[]>([]);

  const history = view === "history";
  const inHistory = useRef(history);
  inHistory.current = history;

  const activeTool = view && view !== "history" ? getHomeToolBySlug(view) : undefined;
  const activeSlug = activeTool?.slug;

  useEffect(() => {
    if (activeTool?.kind !== "ai") return;
    setVisitedAi((previous) =>
      previous.includes(activeTool.slug) ? previous : [...previous, activeTool.slug],
    );
  }, [activeTool]);

  const isAiTool = activeTool?.kind === "ai";

  return (
    <>
      <Dialog
        open={Boolean(activeTool)}
        onOpenChange={(open) => {
          if (!open) setView(null);
        }}
      >
        <DialogContent
          closeLabel={accountCopy[locale].close}
          onCloseAutoFocus={(event) => {
            event.preventDefault();
            if (!inHistory.current) restoreFocus();
          }}
          data-home-tool-dialog={activeSlug}
          className="max-h-[90dvh] w-[calc(100%-2rem)] max-w-5xl gap-0 overflow-y-auto overscroll-contain p-0"
        >
          {activeTool && (
            <>
              <div className="flex flex-wrap items-start justify-between gap-3 border-b border-border/80 py-4 pl-5 pr-16 sm:pl-6 sm:pr-16">
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <DialogTitle className="text-base font-semibold tracking-tight sm:text-lg">
                      {t(activeTool.slug)}
                    </DialogTitle>
                    <span
                      className={cn(
                        "rounded-full px-2.5 py-0.5 text-[11px] font-medium",
                        isAiTool
                          ? "bg-primary/10 text-primary"
                          : "bg-emerald-500/12 text-emerald-700 dark:text-emerald-300",
                      )}
                    >
                      {isAiTool ? t("badges.aiDetail") : t("badges.localDetail")}
                    </span>
                  </div>
                  <DialogDescription className="mt-1 text-xs leading-relaxed text-muted-foreground sm:text-[13px]">
                    {t(`dialogSubtitle.${activeTool.slug}`)}
                  </DialogDescription>
                </div>
                {isAiTool && (
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => setView("history")}
                    className="shrink-0"
                  >
                    <ClockCounterClockwise size={14} />
                    {t("history")}
                  </Button>
                )}
              </div>

              <div className="p-5 sm:p-6">
                {isAiTool && <div ref={setContainer} />}
                {activeTool.engine === "social-packs" && (
                  <div data-home-local-tool-studio="social-media-image-resizer">
                    <SocialSizeGuideBanner />
                    <SocialImagePacks locale={locale} />
                  </div>
                )}
                {activeTool.engine === "before-after" && (
                  <div data-home-local-tool-studio="before-after-image-maker">
                    <BeforeAfterMaker copy={beforeAfterCopy[locale]} />
                  </div>
                )}
                {activeTool.engine === "browser-image" &&
                  isLocalBrowserToolSlug(activeTool.slug) && (
                    <LocalImageToolStudio key={activeTool.slug} slug={activeTool.slug} />
                  )}
              </div>
            </>
          )}
        </DialogContent>
      </Dialog>

      <GenerationsDialog
        open={history}
        locale={locale}
        onOpenChange={(open) => {
          if (!open) setView(null);
        }}
        onCloseAutoFocus={(event) => {
          event.preventDefault();
          restoreFocus();
        }}
      />

      {visitedAi.map((slug) => {
        const page = aiPages.find((item) => item.slug === slug);
        if (!page) return null;
        const compact = { container: activeSlug === slug ? container : null, owner };
        if (slug === "ai-background-remover" || slug === "ai-image-upscaler") {
          return (
            <FixedImageOperationTool key={slug} page={page} compact={compact} locale={locale} />
          );
        }
        return (
          <MarketingToolRunner
            key={slug}
            page={page}
            compact={compact}
            locale={locale}
            prompts={getInternalToolPrompts(slug, locale)}
          />
        );
      })}
    </>
  );
}
