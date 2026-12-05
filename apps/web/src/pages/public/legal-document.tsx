import type { MetaFunction } from "react-router";
import { useLocation } from "react-router";
import { PublicFooter } from "@/components/layout/public-footer";
import { PublicHeader } from "@/components/layout/public-header";
import {
  createPublicLocaleLinks,
  getLocalizedCanonical,
  getPublicLocale,
  getPublicRoute,
} from "@/lib/public-locale";
import { getDefaultSocialImageMeta } from "@/lib/public-social-meta";
import {
  getLegalDocument,
  getLegalMeta,
  type LegalDocumentContent,
} from "../../../marketing/data/legal";

const pageTitles = {
  privacy: {
    title: "Berryon Privacy Policy | Website and AI Canvas Data",
  },
  terms: {
    title: "Berryon Terms of Service | AI Creative Canvas",
  },
} as const;

function getPage(pathname: string) {
  const locale = getPublicLocale(pathname);
  const slug = getPublicRoute(pathname).replaceAll("/", "") as keyof typeof pageTitles;
  const document = getLegalDocument(slug, locale);
  return document ? { document, locale, slug, title: `${document.title} | Berryon` } : undefined;
}

export const handle = { indexable: true };
export const meta: MetaFunction = ({ location }) => {
  const page = getPage(location.pathname);
  if (!page) return [];
  const canonicalPath = `/${page.slug}`;
  const canonical = getLocalizedCanonical(canonicalPath, location.pathname);
  return [
    { title: page.title },
    { name: "description", content: page.document.description },
    { property: "og:title", content: page.title },
    { property: "og:description", content: page.document.description },
    { property: "og:type", content: "website" },
    { property: "og:site_name", content: "Berryon" },
    { property: "og:url", content: canonical },
    ...getDefaultSocialImageMeta(page.locale),
    { name: "twitter:card", content: "summary_large_image" },
    { name: "twitter:title", content: page.title },
    { name: "twitter:description", content: page.document.description },
    ...createPublicLocaleLinks(canonicalPath, location.pathname),
  ];
};

function LegalContent({
  document,
  locale,
}: {
  document: LegalDocumentContent;
  locale: ReturnType<typeof getPublicLocale>;
}) {
  const legalMeta = getLegalMeta(locale);
  const [footerBeforeEmail = "", footerAfterEmail = ""] = legalMeta.footer.split(
    legalMeta.contactEmail,
  );

  return (
    <article className="mx-auto w-full max-w-4xl px-4 pt-14 pb-20 md:px-6 md:pt-16">
      <header className="border-border/70 border-b pb-8">
        <p className="font-bold text-[0.68rem] text-muted-foreground tracking-[0.2em]">
          {legalMeta.eyebrow.toUpperCase()}
        </p>
        <h1 className="mt-5 font-serif text-5xl leading-[0.94] tracking-normal md:text-7xl">
          {document.title}
        </h1>
        <p className="mt-6 max-w-3xl text-muted-foreground leading-7">{document.intro}</p>
        <p className="mt-6 text-muted-foreground text-xs">
          {legalMeta.updatedAtLabel} {document.updatedAt}
        </p>
      </header>

      <div className="space-y-9 py-10">
        {document.sections.map((section) => (
          <section
            className="scroll-mt-28"
            id={section.title.toLowerCase().replaceAll(" ", "-")}
            key={section.title}
          >
            <h2 className="font-semibold text-foreground text-xl tracking-normal">
              {section.title}
            </h2>
            {section.paragraphs?.map((paragraph) => (
              <p className="mt-4 text-muted-foreground text-sm leading-7" key={paragraph}>
                {paragraph}
              </p>
            ))}
            {section.bullets ? (
              <ul className="mt-4 list-disc space-y-2 pl-5 text-muted-foreground text-sm leading-7">
                {section.bullets.map((bullet) => (
                  <li key={bullet}>{bullet}</li>
                ))}
              </ul>
            ) : null}
          </section>
        ))}
      </div>

      <footer className="grid gap-5 border-border/70 border-t pt-8 text-muted-foreground text-sm leading-7 sm:grid-cols-[1fr_auto] sm:items-center">
        <p>
          {footerBeforeEmail}
          <a
            className="text-foreground underline decoration-border underline-offset-4 hover:decoration-foreground"
            href={`mailto:${legalMeta.contactEmail}`}
            rel="nofollow"
          >
            {legalMeta.contactEmail}
          </a>
          {footerAfterEmail}
        </p>
        <a
          className="inline-flex h-11 items-center justify-center rounded-full bg-primary px-5 font-semibold text-primary-foreground transition hover:-translate-y-0.5"
          href="/canvas/new"
        >
          Open canvas
        </a>
      </footer>

      <nav
        className="mt-6 grid gap-3 border-border/70 border-t pt-6 text-sm sm:grid-cols-3"
        data-testid="legal-internal-links"
      >
        {[
          ["Terms", "/terms"],
          ["Free image tools", "/image-tools"],
          ["Prompt library", "/prompts"],
        ].map(([label, href]) => (
          <a
            className="rounded-lg border border-border/70 px-4 py-3 font-medium text-foreground transition hover:bg-card/30"
            href={href}
            key={href}
          >
            {label}
          </a>
        ))}
      </nav>
    </article>
  );
}

export default function LegalDocumentPage() {
  const page = getPage(useLocation().pathname);
  if (!page) return null;

  return (
    <div className="min-h-screen text-foreground">
      <PublicHeader />
      <main id="main-content" tabIndex={-1}>
        <LegalContent document={page.document} locale={page.locale} />
      </main>
      <PublicFooter />
    </div>
  );
}
