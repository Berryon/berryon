import { MagicWand } from "@phosphor-icons/react";
import { useEffect, useState } from "react";
import { type MetaFunction, useLocation } from "react-router";
import { CdnImage } from "@/components/common/cdn-image";
import { PublicFooter } from "@/components/layout/public-footer";
import { PublicHeader } from "@/components/layout/public-header";
import { CopyPromptButton } from "@/components/public/copy-prompt-button";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent } from "@/components/ui/dialog";
import { getLocalizedPublicPath, getPublicLocale } from "@/lib/public-locale";
import { createPublicPageMeta } from "@/lib/public-page-meta";
import { getMarketingModelRoute } from "../../../marketing/components/marketing/marketing-model-routing";
import {
  getPromptBySlug,
  getPromptSourceCategoryGroups,
  type MarketingPrompt,
  prompts,
} from "../../../marketing/data";
import { componentCopy } from "../../../marketing/data/locales/components";
import { pageCopy } from "../../../marketing/data/locales/pages";
import { promptLibraryProof } from "../../../marketing/data/prompt-library-proof";
import { encodeLaunchIntent } from "../../../marketing/lib/launch-intent";
import { createFaqJsonLd } from "../../../marketing/lib/page-meta";
import { getPromptQualityMeta } from "../../../marketing/lib/prompt-quality";
import { applyPromptVariableDefaults } from "../../../marketing/lib/prompt-variable-fill";

const PATH = "/prompts";
const groups = getPromptSourceCategoryGroups();
const promptRelatedLinks = [
  { href: "/gpt-image-2", label: "relatedGptImage2" },
  { href: "/nano-banana-2", label: "relatedNanoBanana2" },
  { href: "/seedance-2-0", label: "relatedSeedance20" },
  { href: "/seedance-2-5", label: "relatedSeedance25" },
] as const;

type PromptIndexCopy = (typeof pageCopy)[ReturnType<typeof getPublicLocale>]["prompts"]["index"];

export const handle = { indexable: true };
export const meta: MetaFunction = (args) => {
  const copy = pageCopy[getPublicLocale(args.location.pathname)].prompts.index;
  return createPublicPageMeta({
    canonicalPath: PATH,
    description: copy.seoDescription,
    imagePath: promptLibraryProof[0].src,
    title: copy.seoTitle,
  })(args);
};

function promptLaunchUrl(prompt: MarketingPrompt) {
  const materializedPrompt = applyPromptVariableDefaults(prompt.prompt);
  return `/app?intent=${encodeLaunchIntent({
    mode: prompt.mediaType,
    modelId: prompt.recommendedModel,
    params: prompt.suggestedParams,
    prompt: materializedPrompt,
    promptId: prompt.slug,
  })}`;
}

function PromptCard({
  onOpen,
  prompt,
}: {
  onOpen: (prompt: MarketingPrompt) => void;
  prompt: MarketingPrompt;
}) {
  return (
    <article
      className="group relative mb-4 inline-block w-full overflow-hidden rounded-xl border border-border bg-card shadow-[0_20px_54px_rgba(0,0,0,0.32)] transition hover:-translate-y-1 hover:border-foreground/30"
      data-prompt-card={prompt.slug}
      style={{ aspectRatio: prompt.aspectRatio }}
    >
      <button
        aria-label={`View prompt details for ${prompt.title}`}
        className="absolute inset-0 z-10 cursor-zoom-in"
        onClick={() => onOpen(prompt)}
        type="button"
      >
        <span className="sr-only">{prompt.title}</span>
      </button>
      <CdnImage
        alt=""
        className="h-full w-full object-cover"
        decoding="async"
        loading="lazy"
        src={prompt.thumbnail}
      />
      <div className="pointer-events-none absolute inset-x-2 bottom-2 z-20 rounded-lg border border-border bg-background/80 p-2 backdrop-blur-xl">
        <div className="flex min-w-0 items-center justify-between gap-2">
          <div className="min-w-0">
            <h2 className="truncate font-medium text-sm">{prompt.title}</h2>
            <p className="mt-1 text-[0.68rem] text-muted-foreground">
              {prompt.recommendedModel} / {prompt.aspectRatio}
            </p>
          </div>
          <span className="shrink-0 rounded-full bg-primary px-2.5 py-1 font-semibold text-[0.68rem] text-primary-foreground">
            View
          </span>
        </div>
      </div>
    </article>
  );
}

function PromptDetail({
  locale,
  onClose,
  prompt,
}: {
  locale: ReturnType<typeof getPublicLocale>;
  onClose: () => void;
  prompt: MarketingPrompt | null;
}) {
  const materializedPrompt = prompt ? applyPromptVariableDefaults(prompt.prompt) : "";
  const quality = prompt ? getPromptQualityMeta(prompt.prompt) : null;
  const modelRoute = prompt ? getMarketingModelRoute(prompt.recommendedModel) : null;

  return (
    <Dialog
      onOpenChange={(open) => {
        if (!open) onClose();
      }}
      open={Boolean(prompt)}
    >
      <DialogContent
        className="grid h-[min(92vh,940px)] max-w-[min(92rem,calc(100vw-1rem))] grid-rows-[minmax(0,0.44fr)_minmax(0,0.56fr)] gap-0 overflow-hidden rounded-2xl border-border bg-card p-0 md:grid-cols-[minmax(0,1fr)_minmax(320px,0.38fr)] md:grid-rows-none"
        srDescription={prompt?.description}
        srTitle={prompt?.title ?? "Prompt detail"}
      >
        <div className="relative grid min-h-0 place-items-center overflow-hidden bg-background p-3">
          {prompt ? (
            <CdnImage
              alt=""
              className="max-h-full max-w-full rounded-xl object-contain"
              src={prompt.thumbnail}
            />
          ) : null}
        </div>
        {prompt && quality ? (
          <aside className="flex min-h-0 flex-col overflow-y-auto border-border border-t p-5 md:border-t-0 md:border-l">
            <p className="font-bold text-[0.68rem] text-muted-foreground tracking-[0.16em]">
              PROMPT DETAIL
            </p>
            <h3 className="mt-5 font-serif text-3xl leading-none tracking-tight">{prompt.title}</h3>
            <div className="mt-4 flex flex-wrap gap-2 text-xs">
              {[
                quality.modeLabel,
                quality.languageLabel,
                ...quality.variables.map((v) => `Replace [${v}]`),
              ].map((label) => (
                <span
                  className="rounded-full border border-border bg-muted/45 px-3 py-1.5"
                  key={label}
                >
                  {label}
                </span>
              ))}
            </div>
            <p className="mt-4 flex-1 rounded-xl border border-border bg-background/55 p-4 text-muted-foreground text-sm leading-7">
              {materializedPrompt}
            </p>
            <div className="mt-4 flex flex-wrap gap-2">
              <span className="rounded-full border border-border px-3 py-1.5 text-xs">
                {prompt.recommendedModel}
              </span>
              <span className="rounded-full border border-border px-3 py-1.5 text-xs">
                {String(prompt.suggestedParams.aspectRatio ?? "auto")}
              </span>
            </div>
            <div className="mt-5 flex flex-wrap gap-2">
              <CopyPromptButton
                key={prompt.slug}
                text={materializedPrompt}
                label={componentCopy[locale].homeGallery.copyPrompt}
                locale={locale}
              />
              <Button asChild>
                <a href={promptLaunchUrl(prompt)}>
                  <MagicWand className="mr-2 h-4 w-4" />
                  Open in canvas
                </a>
              </Button>
              {modelRoute ? (
                <Button asChild variant="ghost">
                  <a href={`${modelRoute}#prompt=${encodeURIComponent(prompt.slug)}`}>
                    Use on tool page
                  </a>
                </Button>
              ) : null}
            </div>
          </aside>
        ) : null}
      </DialogContent>
    </Dialog>
  );
}

function PromptProofStrip({
  copy,
  locale,
  onOpen,
}: {
  copy: PromptIndexCopy;
  locale: ReturnType<typeof getPublicLocale>;
  onOpen: (prompt: MarketingPrompt) => void;
}) {
  return (
    <figure data-testid="prompt-library-proof">
      <p className="mt-4 text-muted-foreground text-sm md:mt-6">{copy.proofCaption}</p>
      <ul className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-5 lg:gap-3">
        {promptLibraryProof.map((item) => {
          const label = copy.proof[item.id];
          const image = (
            <>
              <CdnImage
                alt={label}
                className="aspect-[4/3] w-full rounded-xl object-cover lg:aspect-[4/5]"
                fetchPriority={item.id === "watch" ? "high" : "low"}
                height={item.height}
                loading="eager"
                src={item.src}
                width={item.width}
              />
              <span className="mt-2 block text-sm font-medium">{label}</span>
            </>
          );
          if ("slug" in item) {
            const prompt = getPromptBySlug(item.slug);
            return (
              <li data-prompt-proof={item.id} key={item.id}>
                <button
                  className="block w-full cursor-zoom-in text-left"
                  disabled={!prompt}
                  onClick={() => {
                    if (prompt) onOpen(prompt);
                  }}
                  type="button"
                >
                  {image}
                </button>
              </li>
            );
          }
          return (
            <li data-prompt-proof={item.id} key={item.id}>
              <a className="block" href={getLocalizedPublicPath(item.href, locale)}>
                {image}
              </a>
            </li>
          );
        })}
      </ul>
    </figure>
  );
}

export default function PromptLibraryPage() {
  const { pathname } = useLocation();
  const locale = getPublicLocale(pathname);
  const copy = pageCopy[locale].prompts.index;
  const [filter, setFilter] = useState("all");
  const [selectedPrompt, setSelectedPrompt] = useState<MarketingPrompt | null>(null);
  const visibleGroups = filter === "all" ? groups : groups.filter((group) => group.slug === filter);
  const selectedGroup = groups.find((group) => group.slug === filter);

  useEffect(() => {
    const prefix = "#prompt-grid-detail-";
    if (!window.location.hash.startsWith(prefix)) return;
    const slug = decodeURIComponent(window.location.hash.slice(prefix.length));
    setSelectedPrompt(prompts.find((prompt) => prompt.slug === slug) ?? null);
  }, []);

  const openPrompt = (prompt: MarketingPrompt) => {
    setSelectedPrompt(prompt);
    window.history.pushState(null, "", `#prompt-grid-detail-${encodeURIComponent(prompt.slug)}`);
  };
  const closePrompt = () => {
    setSelectedPrompt(null);
    window.history.replaceState(null, "", window.location.pathname);
  };
  const summary =
    filter === "all"
      ? `${copy.showingAll} ${prompts.length} ${copy.prompts}`
      : `${copy.showing} ${selectedGroup?.prompts.length ?? 0} ${selectedGroup?.label ?? ""} ${copy.prompts}`;

  const faqJsonLd = createFaqJsonLd(copy.faqs);

  return (
    <div className="min-h-screen text-foreground">
      <PublicHeader />
      <main id="main-content" tabIndex={-1}>
        <script
          // biome-ignore lint/security/noDangerouslySetInnerHtml: static schema data
          dangerouslySetInnerHTML={{
            __html: JSON.stringify(faqJsonLd).replaceAll("<", "\\u003c"),
          }}
          type="application/ld+json"
        />
        <section className="mx-auto w-full max-w-7xl px-5 pt-6 pb-6 md:pt-12 md:pb-8">
          <p className="text-sm text-muted-foreground">{copy.eyebrow}</p>
          <h1 className="mt-2 max-w-4xl font-serif text-3xl leading-[1.08] tracking-tight md:mt-3 md:text-5xl">
            {copy.title}
          </h1>
          <PromptProofStrip copy={copy} locale={locale} onOpen={openPrompt} />
          <p className="mt-4 max-w-3xl text-muted-foreground text-sm leading-6">{copy.body}</p>
          <nav
            aria-label={copy.relatedLabel}
            className="mt-3 flex flex-wrap gap-x-5 gap-y-2 text-sm"
          >
            {promptRelatedLinks.map((link) => (
              <a
                className="underline-offset-4 hover:underline"
                href={getLocalizedPublicPath(link.href, locale)}
                key={link.href}
              >
                {copy[link.label]}
              </a>
            ))}
            <a className="underline-offset-4 hover:underline" href="#gpt-image-prompt-guide">
              {copy.guideCta}
            </a>
            <a className="underline-offset-4 hover:underline" href="#prompt-categories">
              {copy.browseCta}
            </a>
          </nav>
        </section>

        <section className="mx-auto w-full max-w-352 px-5 pb-20" data-testid="prompt-category-nav">
          <div className="lg:grid lg:grid-cols-[16rem_minmax(0,1fr)] lg:gap-8">
            <aside className="hidden lg:block">
              <div className="sticky top-24 border-border border-y py-3">
                <p className="px-2 font-bold text-[0.65rem] text-muted-foreground tracking-[0.16em]">
                  {copy.categories}
                </p>
                <p className="mt-2 px-2 text-muted-foreground text-xs">{summary}</p>
                <nav className="mt-4 grid">
                  {[{ label: copy.all, prompts, slug: "all" }, ...groups].map((group) => (
                    <button
                      aria-pressed={filter === group.slug}
                      className={
                        filter === group.slug
                          ? "flex items-center justify-between border-border border-t bg-muted px-2.5 py-2 text-left text-sm"
                          : "flex items-center justify-between border-border border-t px-2.5 py-2 text-left text-muted-foreground text-sm hover:bg-muted/35"
                      }
                      key={group.slug}
                      onClick={() => setFilter(group.slug)}
                      type="button"
                    >
                      <span>{group.label}</span>
                      <span className="text-xs opacity-65">{group.prompts.length}</span>
                    </button>
                  ))}
                </nav>
              </div>
            </aside>

            <div className="min-w-0">
              <div className="sticky top-16 z-20 -mx-5 mb-8 border-border border-y bg-background/88 px-5 py-2 backdrop-blur-xl lg:hidden">
                <p className="mb-2 text-muted-foreground text-xs">{summary}</p>
                <div className="flex gap-2 overflow-x-auto pb-1">
                  {[{ label: copy.all, prompts, slug: "all" }, ...groups].map((group) => (
                    <button
                      aria-pressed={filter === group.slug}
                      className={
                        filter === group.slug
                          ? "shrink-0 rounded-full border border-primary bg-primary px-3 py-1.5 text-primary-foreground text-sm"
                          : "shrink-0 rounded-full border border-border px-3 py-1.5 text-sm"
                      }
                      key={group.slug}
                      onClick={() => setFilter(group.slug)}
                      type="button"
                    >
                      {group.label} <span className="ml-2 opacity-70">{group.prompts.length}</span>
                    </button>
                  ))}
                </div>
              </div>
              <div className="space-y-16" id="prompt-categories">
                {visibleGroups.map((group) => (
                  <section
                    data-prompt-category-section={group.slug}
                    data-testid="prompt-category-section"
                    id={`category-${group.slug}`}
                    key={group.slug}
                  >
                    <div className="mb-6 flex items-end justify-between gap-3 border-border border-t pt-6">
                      <div>
                        <p className="font-bold text-[0.68rem] text-muted-foreground tracking-[0.18em]">
                          {group.label.toUpperCase()}
                        </p>
                        <h2 className="mt-3 font-serif text-4xl leading-none md:text-5xl">
                          {group.label}
                        </h2>
                      </div>
                      <p className="text-muted-foreground text-sm">
                        {group.prompts.length} {copy.prompts}
                      </p>
                    </div>
                    <div
                      className="columns-1 gap-4 md:columns-2 lg:columns-3"
                      data-testid="prompt-grid"
                    >
                      {group.prompts.map((prompt) => (
                        <PromptCard key={prompt.slug} onOpen={openPrompt} prompt={prompt} />
                      ))}
                    </div>
                  </section>
                ))}
              </div>
            </div>
          </div>
        </section>

        <section
          className="mx-auto w-full max-w-7xl px-5 pb-24"
          data-testid="prompt-library-faq"
          id="gpt-image-prompt-guide"
        >
          <h2 className="font-serif text-3xl leading-tight md:text-4xl">{copy.faqTitle}</h2>
          <div className="mt-8 max-w-3xl border-border border-t">
            {copy.faqs.map((faq) => (
              <details className="border-border border-b py-4" key={faq.question}>
                <summary className="cursor-pointer font-medium">{faq.question}</summary>
                <p className="mt-3 text-muted-foreground text-sm leading-7">{faq.answer}</p>
              </details>
            ))}
          </div>
        </section>
      </main>
      <PublicFooter />
      <PromptDetail locale={locale} onClose={closePrompt} prompt={selectedPrompt} />
    </div>
  );
}
