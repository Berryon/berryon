import type { MarketingToolPage } from "../../../marketing/data";
import { getLocalizedToolPages } from "../../../marketing/data";
import { componentCopy } from "../../../marketing/data/locales/components";
import { toolPageFaqCopy } from "../../../marketing/data/locales/tool-page-sections";
import type { MarketingLocale } from "../../../marketing/lib/i18n";
import { getLocalizedPath } from "../../../marketing/lib/i18n";

export function ToolPageFaq({
  collapsed = false,
  page,
  locale,
}: {
  collapsed?: boolean;
  locale: MarketingLocale;
  page: MarketingToolPage;
}) {
  const copy = componentCopy[locale].faq;
  const faqCopy = toolPageFaqCopy[locale];

  if (collapsed) {
    return (
      <section className="border-border/75 border-t" data-testid="faq-block">
        <details className="group mx-auto w-full max-w-352 px-4 md:px-6">
          <summary className="flex min-h-16 cursor-pointer list-none items-center justify-between gap-4 py-4 outline-hidden focus-visible:ring-2 focus-visible:ring-foreground/35 [&::-webkit-details-marker]:hidden">
            <span>
              <span className="font-bold text-[0.68rem] text-muted-foreground tracking-[0.18em]">
                {copy.eyebrow}
              </span>
              <h2 className="mt-1 max-w-3xl font-serif text-2xl leading-tight md:text-3xl">
                {faqCopy.title(page.title)}
              </h2>
            </span>
            <span
              aria-hidden="true"
              className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-muted text-muted-foreground transition group-open:rotate-45 group-open:bg-primary group-open:text-primary-foreground"
            >
              +
            </span>
          </summary>
          <p className="max-w-3xl pb-4 text-muted-foreground text-sm leading-6">
            {faqCopy.body(page.primaryKeyword)}
          </p>
          <div className="border-border/75 border-t">
            {page.faqs.map((faq) => (
              <details className="group/item border-border/75 border-b" key={faq.question}>
                <summary className="min-h-14 cursor-pointer list-none py-4 font-medium outline-hidden focus-visible:ring-2 focus-visible:ring-foreground/35 [&::-webkit-details-marker]:hidden">
                  {faq.question}
                </summary>
                <p className="max-w-3xl pb-5 text-muted-foreground text-sm leading-6">
                  {faq.answer}
                </p>
              </details>
            ))}
          </div>
        </details>
      </section>
    );
  }

  return (
    <section
      className="relative overflow-hidden border-border/75 border-t py-14 md:py-24"
      data-testid="faq-block"
    >
      <div className="relative mx-auto grid w-full max-w-352 gap-5 px-4 md:gap-8 md:px-6 lg:grid-cols-[0.72fr_1.28fr] lg:gap-12">
        <div className="lg:sticky lg:top-24 lg:self-start">
          <p className="font-bold text-[0.68rem] text-muted-foreground tracking-[0.18em]">
            {copy.eyebrow}
          </p>
          <h2 className="mt-4 max-w-md font-serif text-3xl leading-none tracking-[-0.04em] sm:text-4xl md:text-5xl">
            {faqCopy.title(page.title)}
          </h2>
          <p className="mt-5 max-w-md text-muted-foreground text-sm leading-6">
            {faqCopy.body(page.primaryKeyword)}
          </p>
        </div>

        <div className="border-border/75 border-t">
          {page.faqs.map((faq, index) => (
            <details
              className="group border-border/75 border-b transition duration-300 open:bg-card/25 hover:bg-muted/25 focus-within:bg-muted/25"
              key={faq.question}
              open={index === 0}
            >
              <summary className="min-h-14 cursor-pointer list-none py-4 font-medium text-foreground outline-hidden transition focus-visible:ring-2 focus-visible:ring-foreground/35 focus-visible:ring-offset-2 focus-visible:ring-offset-background md:px-5 [&::-webkit-details-marker]:hidden">
                <span className="flex items-center justify-between gap-3 sm:gap-5">
                  <span className="leading-6 wrap-break-word">{faq.question}</span>
                  <span
                    aria-hidden="true"
                    className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-muted/65 text-muted-foreground transition duration-300 group-hover:text-foreground group-open:rotate-45 group-open:bg-primary group-open:text-primary-foreground sm:h-8 sm:w-8"
                  >
                    +
                  </span>
                </span>
              </summary>
              <p className="max-w-3xl pb-5 text-muted-foreground text-sm leading-6 wrap-break-word md:px-5">
                {faq.answer}
              </p>
            </details>
          ))}
        </div>
      </div>
    </section>
  );
}

export function RelatedTools({
  page,
  locale,
}: {
  locale: MarketingLocale;
  page: Pick<MarketingToolPage, "relatedTools">;
}) {
  const copy = componentCopy[locale].relatedTools;
  const toolPages = getLocalizedToolPages(locale);
  const related = page.relatedTools
    .map((slug) => toolPages.find((tool) => tool.slug === slug))
    .filter((tool): tool is MarketingToolPage => Boolean(tool));

  return (
    <section className="border-border/75 border-t py-14 md:py-20" data-testid="related-tools">
      <div className="mx-auto w-full max-w-352 px-4 md:px-6">
        <div className="mb-8 max-w-2xl md:mb-10">
          <span className="inline-flex items-center rounded-md border border-border bg-muted px-2.5 py-1 font-medium text-muted-foreground text-xs">
            {copy.eyebrow}
          </span>
          <h2 className="mt-5 font-serif text-3xl leading-none tracking-[-0.04em] sm:text-4xl md:text-5xl">
            {copy.defaultTitle}
          </h2>
          <p className="mt-5 max-w-2xl text-muted-foreground leading-7">{copy.body}</p>
        </div>
        <div className="grid border-border/75 border-t md:grid-cols-3">
          {related.map((tool, index) => (
            <article
              className="group border-border/75 border-b transition duration-300 hover:bg-card/25 focus-within:bg-card/25 md:not-last:border-r"
              key={tool.slug}
            >
              <a
                className="flex min-h-full flex-col py-5 focus-visible:outline-hidden md:p-5"
                href={getLocalizedPath(tool.route, locale)}
              >
                <div className="flex items-start justify-between gap-4">
                  <p className="font-medium leading-6 wrap-break-word">{tool.title}</p>
                  <span className="shrink-0 text-muted-foreground text-xs">0{index + 1}</span>
                </div>
                <p className="mt-4 text-muted-foreground text-sm leading-6 wrap-break-word md:line-clamp-3">
                  {tool.description}
                </p>
                <div className="mt-auto pt-6">
                  <div className="flex flex-col items-start gap-3 border-border/75 border-t pt-4 sm:flex-row sm:flex-wrap sm:items-center sm:justify-between">
                    <span className="max-w-full text-muted-foreground text-xs wrap-break-word">
                      {tool.primaryKeyword}
                    </span>
                    <span className="font-medium text-muted-foreground text-sm transition-colors group-hover:text-foreground">
                      {copy.openRoute}
                    </span>
                  </div>
                </div>
              </a>
            </article>
          ))}
        </div>
      </div>
    </section>
  );
}
