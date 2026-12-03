import { ArrowLeft, CaretRight, ClockCounterClockwise } from "@phosphor-icons/react";
import { useEffect, useMemo, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogTitle } from "@/components/ui/dialog";
import { normalizeLanguage } from "@/i18n/language";
import { FixedImageOperationTool } from "../../../marketing/components/marketing/FixedImageOperationTool";
import { MarketingToolRunner } from "../../../marketing/components/marketing/MarketingToolRunner";
import {
  getInternalToolPrompts,
  isFixedStyleMarketingTool,
} from "../../../marketing/data/internal-tool-prompts";
import { accountCopy } from "../../../marketing/data/locales/account";
import { getLocalizedToolPages } from "../../../marketing/data/tools";
import { GenerationsDialog } from "./generations-dialog";
import { shortcuts } from "./home-tools-row";

type Props = {
  owner: string;
  view: string | null;
  setView: (view: string | null) => void;
  restoreFocus: () => void;
};

export default function ToolDialog({ owner, view, setView, restoreFocus }: Props) {
  const { t, i18n } = useTranslation("app", { keyPrefix: "homeTools" });
  const locale = normalizeLanguage(i18n.resolvedLanguage);
  const entries = useMemo(() => {
    const pages = getLocalizedToolPages(locale);
    const launch = shortcuts.map(({ slug }) => {
      const title = t(slug);
      if (slug === "ai-background-changer")
        return {
          slug,
          title,
          description: title,
          primaryKeyword: title,
          requiresReferenceImage: true,
        };
      const page = pages.find((item) => item.slug === slug);
      if (!page) throw new Error(`Missing home tool: ${slug}`);
      return { ...page, title };
    });
    // Other upload-only recipes need no controls beyond this compact runner.
    return [
      ...launch,
      ...pages.filter(
        (page) =>
          page.requiresReferenceImage &&
          page.slug !== "retro-geometric-poster-maker" &&
          isFixedStyleMarketingTool(page.slug),
      ),
    ];
  }, [locale, t]);
  const [container, setContainer] = useState<HTMLDivElement | null>(null);
  // Keep visited runners alive for this account so closing a dialog during admission or polling keeps the same task.
  const [visited, setVisited] = useState<string[]>([]);
  const active = entries.find((item) => item.slug === view);
  useEffect(() => {
    if (active)
      setVisited((previous) =>
        previous.includes(active.slug) ? previous : [...previous, active.slug],
      );
  }, [active]);
  const history = view === "history";
  const inHistory = useRef(history);
  inHistory.current = history;
  const title = active?.title ?? t("all");
  return (
    <>
      <Dialog
        open={Boolean(view && !history)}
        onOpenChange={(open) => {
          if (!open) setView(null);
        }}
      >
        <DialogContent
          aria-describedby={undefined}
          closeLabel={accountCopy[locale].close}
          onCloseAutoFocus={(event) => {
            event.preventDefault();
            if (!inHistory.current) restoreFocus();
          }}
          className="max-h-[85dvh] w-[calc(100%-2rem)] max-w-2xl gap-0 overflow-y-auto overscroll-contain p-0"
        >
          <div className="border-b border-border px-5 py-4 pr-12">
            {active && (
              <Button
                size="sm"
                variant="ghost"
                className="mb-2 -ml-3"
                onClick={() => setView("directory")}
              >
                <ArrowLeft />
                {t("back")}
              </Button>
            )}
            <DialogTitle>{title}</DialogTitle>
          </div>
          {active ? (
            <div ref={setContainer} className="p-5" />
          ) : (
            <div className="grid gap-1 p-3 sm:grid-cols-2">
              {entries.map((item) => (
                <Button
                  key={item.slug}
                  className="h-auto justify-between whitespace-normal px-3 py-3 text-left"
                  variant="ghost"
                  onClick={() => setView(item.slug)}
                >
                  {item.title}
                  <CaretRight />
                </Button>
              ))}
            </div>
          )}
          <div className="border-t border-border px-5 py-3">
            <Button size="sm" variant="outline" onClick={() => setView("history")}>
              <ClockCounterClockwise />
              {t("history")}
            </Button>
          </div>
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
      {visited.map((slug) => {
        const page = entries.find((item) => item.slug === slug);
        if (!page) return null;
        const compact = { container: view === slug ? container : null, owner };
        if (slug === "ai-background-remover" || slug === "ai-image-upscaler")
          return (
            <FixedImageOperationTool key={slug} page={page} compact={compact} locale={locale} />
          );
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
