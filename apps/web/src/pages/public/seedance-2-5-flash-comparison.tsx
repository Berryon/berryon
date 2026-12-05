import { type MetaFunction, useLocation } from "react-router";
import { PublicFooter } from "@/components/layout/public-footer";
import { PublicHeader } from "@/components/layout/public-header";
import {
  getLocalizedCanonical,
  getLocalizedPublicPath,
  getPublicLocale,
} from "@/lib/public-locale";
import { createPublicPageMeta } from "@/lib/public-page-meta";
import {
  getSeedanceFlashComparisonCopy,
  seedanceFlashComparisonPageLocales,
} from "../../../marketing/data/locales/seedance-2-5-flash-comparison";
import {
  seedanceFlashComparisonRoute,
  seedanceFlashComparisonTestSource,
  seedanceFlashComparisonUpdated,
} from "../../../marketing/data/seedance-2-5-flash-comparison";

export const handle = { indexable: true };

export const meta: MetaFunction = (args) => {
  const copy = getSeedanceFlashComparisonCopy(getPublicLocale(args.location.pathname));
  return createPublicPageMeta({
    availableLocales: seedanceFlashComparisonPageLocales,
    canonicalPath: seedanceFlashComparisonRoute,
    title: copy.title,
    description: copy.description,
  })(args);
};

function DataTable({ head, rows }: { head: string[]; rows: string[][] }) {
  return (
    <div className="mt-6 overflow-x-auto">
      <table className="w-full min-w-[38rem] text-left text-sm">
        <thead>
          <tr>
            {head.map((cell) => (
              <th key={cell} scope="col" className="border-b border-border py-4 pr-5">
                {cell}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => (
            <tr key={row[0]}>
              {row.map((cell, index) =>
                index === 0 ? (
                  <th
                    key={cell}
                    scope="row"
                    className="border-b border-border/70 py-4 pr-5 font-medium"
                  >
                    {cell}
                  </th>
                ) : (
                  <td
                    key={cell}
                    className="border-b border-border/70 py-4 pr-5 text-muted-foreground"
                  >
                    {cell}
                  </td>
                ),
              )}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export default function SeedanceFlashComparisonPage() {
  const { pathname } = useLocation();
  const locale = getPublicLocale(pathname);
  const copy = getSeedanceFlashComparisonCopy(locale);
  const canonical = getLocalizedCanonical(seedanceFlashComparisonRoute, pathname);

  return (
    <div className="min-h-screen text-foreground">
      <PublicHeader />
      <main
        className="mx-auto max-w-[80rem] px-5 py-12 md:px-8 md:py-16"
        data-testid="seedance-flash-comparison"
        id="main-content"
        tabIndex={-1}
      >
        <script
          // biome-ignore lint/security/noDangerouslySetInnerHtml: static structured page data
          dangerouslySetInnerHTML={{
            __html: JSON.stringify({
              "@context": "https://schema.org",
              "@type": "Article",
              headline: copy.heading,
              description: copy.description,
              datePublished: seedanceFlashComparisonUpdated,
              dateModified: seedanceFlashComparisonUpdated,
              mainEntityOfPage: canonical,
            }),
          }}
          type="application/ld+json"
        />
        <script
          // biome-ignore lint/security/noDangerouslySetInnerHtml: static structured page data
          dangerouslySetInnerHTML={{
            __html: JSON.stringify({
              "@context": "https://schema.org",
              "@type": "FAQPage",
              mainEntity: copy.questions.map(([question, answer]) => ({
                "@type": "Question",
                name: question,
                acceptedAnswer: { "@type": "Answer", text: answer },
              })),
            }),
          }}
          type="application/ld+json"
        />

        <p className="text-xs font-bold tracking-[0.16em] text-muted-foreground">{copy.eyebrow}</p>
        <h1 className="mt-4 max-w-5xl font-serif text-4xl font-semibold leading-[1.02] tracking-[-0.04em] md:text-6xl">
          {copy.heading}
        </h1>
        <p className="mt-5 max-w-3xl text-base leading-8 text-muted-foreground">{copy.intro}</p>
        <div className="mt-6 flex flex-wrap gap-3">
          <a
            className="inline-flex h-11 items-center justify-center rounded-full bg-primary px-5 font-medium text-primary-foreground text-sm"
            href={getLocalizedPublicPath("/seedance-2-5-flash", locale)}
          >
            {copy.ctaFlash}
          </a>
          <a
            className="inline-flex h-11 items-center justify-center rounded-full border border-border px-5 font-medium text-sm"
            href={getLocalizedPublicPath("/seedance-2-5", locale)}
          >
            {copy.ctaFull}
          </a>
        </div>
        <p className="mt-6 text-xs text-muted-foreground">{copy.lastUpdated}</p>

        <section className="mt-14 border-t border-border pt-10">
          <h2 className="font-serif text-3xl md:text-4xl">{copy.decisionTitle}</h2>
          <div className="mt-7 grid gap-5 md:grid-cols-3">
            {copy.decisions.map((decision) => (
              <article key={decision.title} className="rounded-2xl bg-muted/40 p-5">
                <p className="text-xs font-bold tracking-[0.16em] text-muted-foreground">
                  {decision.model}
                </p>
                <h3 className="mt-2 font-semibold">{decision.title}</h3>
                <p className="mt-2 text-sm leading-6 text-muted-foreground">{decision.body}</p>
              </article>
            ))}
          </div>
        </section>

        <section className="mt-14 border-t border-border pt-10">
          <h2 className="font-serif text-3xl md:text-4xl">{copy.specTitle}</h2>
          <DataTable head={copy.specHead} rows={copy.specRows} />
        </section>

        <section className="mt-14 border-t border-border pt-10">
          <h2 className="font-serif text-3xl md:text-4xl">{copy.priceTitle}</h2>
          <DataTable head={copy.priceHead} rows={copy.priceRows} />
          <p className="mt-4 max-w-4xl text-xs leading-6 text-muted-foreground">{copy.priceNote}</p>
        </section>

        <section
          className="mt-14 border-t border-border pt-10"
          data-testid="seedance-flash-comparison-faq"
        >
          <h2 className="font-serif text-3xl md:text-4xl">{copy.questionsTitle}</h2>
          <div className="mt-7 grid gap-6 md:grid-cols-2">
            {copy.questions.map(([question, answer]) => (
              <article key={question}>
                <h3 className="font-semibold">{question}</h3>
                <p className="mt-2 text-sm leading-6 text-muted-foreground">{answer}</p>
              </article>
            ))}
          </div>
        </section>

        <section className="mt-14 border-t border-border pt-10">
          <h2 className="font-serif text-3xl md:text-4xl">{copy.testTitle}</h2>
          <p className="mt-4 max-w-4xl text-sm leading-7 text-muted-foreground">{copy.testIntro}</p>
          <div className="mt-7 grid gap-5 md:grid-cols-3">
            {copy.tests.map((test) => (
              <article key={test.title} className="border-t border-border pt-4">
                <h3 className="font-serif text-2xl">{test.title}</h3>
                <p className="mt-2 text-sm leading-6 text-muted-foreground">{test.brief}</p>
                <p className="mt-3 text-sm leading-6">{test.result}</p>
              </article>
            ))}
          </div>
          <p className="mt-5 max-w-4xl text-xs leading-6 text-muted-foreground">{copy.testNote}</p>
          <a
            className="mt-3 inline-block text-xs underline underline-offset-4"
            href={seedanceFlashComparisonTestSource}
            rel="noreferrer"
            target="_blank"
          >
            {copy.testSource}
          </a>
        </section>

        <section className="mt-14 border-t border-border pt-10">
          <h2 className="font-serif text-3xl md:text-4xl">{copy.costTitle}</h2>
          <DataTable head={copy.costHead} rows={copy.costRows} />
          <p className="mt-4 max-w-4xl text-xs leading-6 text-muted-foreground">{copy.costNote}</p>
        </section>

        <section className="mt-14 border-t border-border pt-10">
          <h2 className="font-serif text-3xl md:text-4xl">{copy.limitsTitle}</h2>
          <ul className="mt-5 max-w-4xl space-y-3 text-sm leading-6 text-muted-foreground">
            {copy.limits.map((limit) => (
              <li key={limit}>• {limit}</li>
            ))}
          </ul>
        </section>

        <section className="mt-14 border-t border-border pt-10">
          <h2 className="font-serif text-3xl md:text-4xl">{copy.methodologyTitle}</h2>
          <p className="mt-4 max-w-4xl text-sm leading-7 text-muted-foreground">
            {copy.methodology}
          </p>
          <ul className="mt-4 flex flex-wrap gap-x-5 gap-y-2 text-xs underline underline-offset-4">
            {copy.sources.map(([label, href]) => (
              <li key={href}>
                <a href={href} rel="noreferrer" target="_blank">
                  {label} ↗
                </a>
              </li>
            ))}
          </ul>
        </section>

        <section className="mt-14 border-t border-border pt-8">
          <h2 className="font-serif text-2xl">{copy.relatedTitle}</h2>
          <div className="mt-4 flex flex-wrap gap-6 text-sm underline underline-offset-4">
            {copy.related.map(([label, href]) => (
              <a href={getLocalizedPublicPath(href, locale)} key={href}>
                {label} →
              </a>
            ))}
          </div>
        </section>
      </main>
      <PublicFooter />
    </div>
  );
}
