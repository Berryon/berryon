import type { MarketingToolPage } from "../../../marketing/data";
import { getToolPageStandardSections } from "../../../marketing/data";
import { toolPageSectionsCopy } from "../../../marketing/data/locales/tool-page-sections";
import type { MarketingLocale } from "../../../marketing/lib/i18n";

export function ToolStandardSections({
  page,
  locale,
}: {
  locale: MarketingLocale;
  page: MarketingToolPage;
}) {
  const sections = getToolPageStandardSections(page.slug, locale);
  const copy = toolPageSectionsCopy[locale];

  return (
    <>
      {sections.useCases.length ? (
        <section className="py-16" data-testid="tool-standard-sections" id="examples">
          <div className="mx-auto grid w-full max-w-352 gap-8 px-4 md:px-6 lg:grid-cols-[0.7fr_1.3fr]">
            <div>
              <span className="inline-flex items-center rounded-md border border-border bg-muted px-2.5 py-1 font-medium text-muted-foreground text-xs">
                {copy.useCases}
              </span>
              <h2 className="mt-5 font-serif text-4xl leading-none tracking-normal md:text-5xl">
                {copy.useCasesTitle}
              </h2>
            </div>
            <div className="grid border-border/75 border-t md:grid-cols-3">
              {sections.useCases.map((item) => (
                <article
                  className="border-border/75 border-b py-5 md:px-5 md:not-last:border-r"
                  key={item.title}
                >
                  <h3 className="font-medium text-sm leading-6">{item.title}</h3>
                  <p className="mt-3 text-muted-foreground text-sm leading-6">{item.body}</p>
                </article>
              ))}
            </div>
          </div>
        </section>
      ) : null}

      <section className="mx-auto grid w-full max-w-352 gap-8 px-4 py-16 md:px-6 lg:grid-cols-[0.7fr_1.3fr]">
        <div>
          <span className="inline-flex items-center rounded-md border border-border bg-muted px-2.5 py-1 font-medium text-muted-foreground text-xs">
            {copy.steps}
          </span>
          <h2 className="mt-5 font-serif text-4xl leading-none tracking-normal md:text-5xl">
            {copy.stepsTitle}
          </h2>
        </div>
        <div className="grid border-border/75 border-t md:grid-cols-3">
          {sections.steps.map((item, index) => (
            <article
              className="border-border/75 border-b py-6 md:px-5 md:not-last:border-r"
              key={item.title}
            >
              <p className="font-serif text-3xl leading-none text-muted-foreground">
                {String(index + 1).padStart(2, "0")}
              </p>
              <h3 className="mt-5 font-medium leading-6">{item.title}</h3>
              <p className="mt-3 text-muted-foreground text-sm leading-6">{item.body}</p>
            </article>
          ))}
        </div>
      </section>

      {sections.limits.length ? (
        <section className="py-16" data-testid="tool-result-boundaries">
          <div className="mx-auto grid w-full max-w-352 gap-8 px-4 md:px-6 lg:grid-cols-[0.7fr_1.3fr]">
            <div>
              <span className="inline-flex items-center rounded-md border border-border bg-muted px-2.5 py-1 font-medium text-muted-foreground text-xs">
                {copy.limits}
              </span>
              <h2 className="mt-5 font-serif text-4xl leading-none tracking-normal md:text-5xl">
                {copy.limitsTitle}
              </h2>
            </div>
            <div className="grid border-border/75 border-t md:grid-cols-3">
              {sections.limits.map((item) => (
                <article
                  className="border-border/75 border-b py-5 md:px-5 md:not-last:border-r"
                  key={item.title}
                >
                  <h3 className="font-medium text-sm leading-6">{item.title}</h3>
                  <p className="mt-3 text-muted-foreground text-sm leading-6">{item.body}</p>
                </article>
              ))}
            </div>
          </div>
        </section>
      ) : null}
    </>
  );
}
