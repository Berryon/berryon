import type { MetaFunction } from "react-router";
import { useLocation } from "react-router";
import { PublicFooter } from "@/components/layout/public-footer";
import { PublicHeader } from "@/components/layout/public-header";
import {
  createPublicLocaleLinks,
  getLocalizedCanonical,
  getLocalizedPublicPath,
  getPublicLocale,
  getPublicRoute,
} from "@/lib/public-locale";
import { getDefaultSocialImageMeta } from "@/lib/public-social-meta";
import { BrowserImageToolProofGallery } from "../../../marketing/components/marketing/BrowserImageToolProofGallery";
import { BrowserImageToolWorkbench } from "../../../marketing/components/marketing/BrowserImageToolWorkbench";
import { SpriteSheetExample } from "../../../marketing/components/marketing/SpriteSheetExample";
import { SpriteSheetMaker } from "../../../marketing/components/marketing/SpriteSheetMaker";
import { localizeBrowserImageToolPage } from "../../../marketing/data/browser-image-tool-locale";
import {
  type BrowserImageToolPage,
  browserImageToolPages,
  getBrowserImageToolPageByRoute,
} from "../../../marketing/data/browser-image-tools";

export const handle = { indexable: true };

function resolveBrowserImageToolPage(pathname: string) {
  const page = getBrowserImageToolPageByRoute(getPublicRoute(pathname));
  if (!page) return null;
  return localizeBrowserImageToolPage(page, getPublicLocale(pathname));
}

export const meta: MetaFunction = ({ location }) => {
  const page = resolveBrowserImageToolPage(location.pathname);
  if (!page) return [];
  const canonical = getLocalizedCanonical(page.route, location.pathname);
  return [
    { title: page.seo.title },
    { name: "description", content: page.seo.description },
    { property: "og:title", content: page.seo.title },
    { property: "og:description", content: page.seo.description },
    { property: "og:type", content: "website" },
    { property: "og:site_name", content: "Berryon" },
    { property: "og:url", content: canonical },
    ...getDefaultSocialImageMeta(getPublicLocale(location.pathname)),
    { name: "twitter:card", content: "summary_large_image" },
    { name: "twitter:title", content: page.seo.title },
    { name: "twitter:description", content: page.seo.description },
    ...createPublicLocaleLinks(page.route, location.pathname),
  ];
};

function RelatedTools({
  locale,
  page,
}: {
  locale: ReturnType<typeof getPublicLocale>;
  page: BrowserImageToolPage;
}) {
  const related = page.related
    .map((id) => browserImageToolPages.find((candidate) => candidate.id === id))
    .filter((candidate): candidate is BrowserImageToolPage => Boolean(candidate));

  return (
    <section className="mx-auto w-full max-w-[88rem] px-4 pb-24 md:px-6">
      <div className="border-border/75 border-t pt-10">
        <div className="flex flex-col gap-4 md:flex-row md:items-end md:justify-between">
          <div>
            <p className="font-bold text-[0.68rem] text-muted-foreground tracking-[0.18em]">
              {page.ui?.relatedEyebrow ?? "MORE LOCAL IMAGE TOOLS"}
            </p>
            <h2 className="mt-3 text-3xl">
              {page.ui?.relatedTitle ?? "Keep the prep work in the browser."}
            </h2>
          </div>
          <a
            className="inline-flex h-11 items-center justify-center rounded-full border border-border bg-background/60 px-5 font-semibold text-sm transition hover:-translate-y-0.5 hover:bg-muted/55"
            href={getLocalizedPublicPath("/image-tools", locale)}
          >
            {page.ui?.viewAll ?? "View all image tools"}
          </a>
        </div>
        <div className="mt-5 grid border-border/75 border-t md:grid-cols-3">
          {related.map((relatedPage) => (
            <a
              className="border-border/75 border-b py-5 transition hover:bg-card/25 md:px-5 md:not-last:border-r"
              href={getLocalizedPublicPath(relatedPage.route, locale)}
              key={relatedPage.id}
            >
              <p className="font-semibold text-sm">{relatedPage.shortTitle}</p>
              <p className="mt-2 text-muted-foreground text-xs leading-5">
                {relatedPage.description}
              </p>
            </a>
          ))}
        </div>
      </div>
    </section>
  );
}

function heroLayoutClass(page: BrowserImageToolPage) {
  if (page.kind !== "crop" && page.proofs && page.proofs.length > 0) return undefined;
  if (page.kind === "sprite") return "grid gap-10 lg:grid-cols-2 lg:items-start";
  return "grid gap-10 lg:grid-cols-[minmax(0,0.72fr)_minmax(20rem,0.38fr)] lg:items-end";
}

function HeroSupport({ page }: { page: BrowserImageToolPage }) {
  if (page.kind !== "crop" && page.proofs && page.proofs.length > 0) return null;
  if (page.kind === "sprite") return <SpriteSheetExample />;
  return (
    <aside className="border-border/75 border-y py-5">
      <p className="font-bold text-[0.68rem] text-muted-foreground tracking-[0.18em]">
        LOCAL FIRST
      </p>
      <div className="mt-4 space-y-3 text-sm">
        {[
          ["Login", "Not required"],
          ["Upload", "Never leaves device"],
          ["Credits", "Not used"],
          ["Next", "Edit in canvas"],
        ].map(([label, value], index) => (
          <div
            className={index < 3 ? "flex gap-4 border-border border-b pb-3" : "flex gap-4"}
            key={label}
          >
            <span className="text-muted-foreground">{label}</span>
            {index === 3 ? (
              <a className="ml-auto font-medium hover:underline" href="/canvas/new">
                {value}
              </a>
            ) : (
              <span className="ml-auto font-medium">{value}</span>
            )}
          </div>
        ))}
      </div>
    </aside>
  );
}

function ExampleList({ page }: { page: BrowserImageToolPage }) {
  return (
    <div>
      <p className="font-bold text-[0.68rem] text-muted-foreground tracking-[0.18em]">
        {page.ui?.examplesEyebrow ?? "EXAMPLES"}
      </p>
      <div className="mt-4 grid border-border/75 border-t sm:grid-cols-2">
        {page.examples.map((example) => (
          <article
            className="border-border/75 border-b py-5 sm:px-5 sm:odd:border-r"
            key={example.title}
          >
            <h2 className="font-semibold text-base">{example.title}</h2>
            <p className="mt-2 text-muted-foreground text-sm leading-6">{example.body}</p>
          </article>
        ))}
      </div>
    </div>
  );
}

function ToolNotes({ page }: { page: BrowserImageToolPage }) {
  if (page.proofs && page.proofs.length > 0) {
    return (
      <section className="mx-auto w-full max-w-[88rem] px-4 pb-20 md:px-6">
        <ExampleList page={page} />
        <details className="mt-8 border-border/75 border-t py-4">
          <summary className="cursor-pointer font-bold text-[0.68rem] text-muted-foreground tracking-[0.18em]">
            {page.ui?.faqSummary ?? "FAQ"}
          </summary>
          <div className="mt-4 divide-y divide-border/75 border-border/75 border-t">
            {page.faqs.map((faq) => (
              <div className="py-4" key={faq.question}>
                <h3 className="font-medium text-sm">{faq.question}</h3>
                <p className="mt-3 text-muted-foreground text-sm leading-6">{faq.answer}</p>
              </div>
            ))}
          </div>
        </details>
      </section>
    );
  }

  return (
    <section className="mx-auto grid w-full max-w-[88rem] gap-10 px-4 pb-20 md:px-6 lg:grid-cols-[0.9fr_1.1fr]">
      <ExampleList page={page} />
      <div>
        <p className="font-bold text-[0.68rem] text-muted-foreground tracking-[0.18em]">FAQ</p>
        <div className="mt-4 divide-y divide-border/75 border-border/75 border-t">
          {page.faqs.map((faq) => (
            <details className="group py-4" key={faq.question}>
              <summary className="cursor-pointer font-medium text-sm">{faq.question}</summary>
              <p className="mt-3 text-muted-foreground text-sm leading-6">{faq.answer}</p>
            </details>
          ))}
        </div>
      </div>
    </section>
  );
}

export default function BrowserImageToolRoute() {
  const { pathname } = useLocation();
  const locale = getPublicLocale(pathname);
  const page = resolveBrowserImageToolPage(pathname);
  if (!page) return null;
  const proofs = page.proofs ?? [];
  const proofGallery =
    proofs.length > 0 && page.ui ? (
      <BrowserImageToolProofGallery
        eyebrow={page.ui.proofEyebrow}
        note={page.ui.proofNote}
        proofs={proofs}
        title={page.ui.proofTitle}
      />
    ) : null;

  return (
    <div className="min-h-screen text-foreground">
      <PublicHeader />
      <main id="main-content" tabIndex={-1}>
        <section className="mx-auto w-full max-w-[88rem] px-4 py-16 md:px-6 md:py-20">
          <div className={heroLayoutClass(page)}>
            <div>
              <p className="font-bold text-[0.68rem] text-muted-foreground tracking-[0.2em]">
                {page.eyebrow}
              </p>
              <h1 className="mt-5 max-w-4xl text-5xl leading-[0.92] md:text-7xl">{page.title}</h1>
              <p className="mt-6 max-w-2xl text-muted-foreground leading-7">{page.description}</p>
            </div>
            <HeroSupport page={page} />
          </div>

          {page.kind !== "crop" ? proofGallery : null}

          <div className="mt-10">
            {page.kind === "sprite" ? (
              <SpriteSheetMaker page={page} />
            ) : (
              <BrowserImageToolWorkbench page={page} />
            )}
          </div>
          {page.kind === "crop" ? proofGallery : null}
        </section>

        <ToolNotes page={page} />
        <RelatedTools locale={locale} page={page} />
      </main>
      <PublicFooter />
    </div>
  );
}
