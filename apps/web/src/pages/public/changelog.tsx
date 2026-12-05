import { Check, LinkSimple } from "@phosphor-icons/react";
import { useState } from "react";
import ReactMarkdown from "react-markdown";
import { type MetaFunction, useLocation } from "react-router";
import { PublicFooter } from "@/components/layout/public-footer";
import { PublicHeader } from "@/components/layout/public-header";
import { ChangelogStory } from "@/components/public/changelog-story";
import { getPublicLocale } from "@/lib/public-locale";
import { createPublicPageMeta } from "@/lib/public-page-meta";
import { changelogEntries } from "../../../marketing/data/changelog";
import { getChangelogContent } from "../../../marketing/data/changelog-loader";
import { pageCopy } from "../../../marketing/data/locales/pages";
import { localeDateFormat } from "../../../marketing/lib/i18n";

const canonicalPath = "/changelog";

export const handle = { indexable: true };
export const meta: MetaFunction = (args) => {
  const copy = pageCopy[getPublicLocale(args.location.pathname)].changelog;
  return createPublicPageMeta({
    canonicalPath,
    description: copy.seo.description,
    title: copy.seo.title,
  })(args);
};

export default function ChangelogPage() {
  const locale = getPublicLocale(useLocation().pathname);
  const copy = pageCopy[locale].changelog;
  const [copiedVersion, setCopiedVersion] = useState("");

  async function copyPermalink(version: string) {
    try {
      await navigator.clipboard.writeText(`${location.origin}${location.pathname}#${version}`);
      setCopiedVersion(version);
      window.setTimeout(() => setCopiedVersion(""), 1600);
    } catch {
      setCopiedVersion("");
    }
  }

  return (
    <div className="min-h-screen text-foreground">
      <PublicHeader />
      <main id="main-content" tabIndex={-1}>
        <script
          // biome-ignore lint/security/noDangerouslySetInnerHtml: static schema data
          dangerouslySetInnerHTML={{
            __html: JSON.stringify({
              "@context": "https://schema.org",
              "@type": "CollectionPage",
              description: copy.jsonLdDescription,
              name: copy.jsonLdName,
            }),
          }}
          type="application/ld+json"
        />
        <section className="mx-auto w-full max-w-5xl px-4 pt-14 pb-10 md:px-6 md:pt-16 md:pb-12">
          <div className="grid gap-8 border-border border-b pb-10 lg:grid-cols-[1fr_auto] lg:items-end">
            <div>
              <p className="font-bold text-[0.68rem] text-muted-foreground tracking-[0.2em]">
                {copy.eyebrow}
              </p>
              <h1 className="mt-5 font-serif text-5xl leading-[0.94] tracking-normal md:text-7xl">
                {copy.title}
              </h1>
              <p className="mt-6 max-w-2xl text-muted-foreground leading-7">{copy.body}</p>
            </div>
            <a
              className="inline-flex h-12 items-center justify-center rounded-full bg-primary px-7 font-semibold text-primary-foreground transition hover:-translate-y-0.5"
              href="/canvas/new"
            >
              {copy.cta}
            </a>
          </div>
        </section>

        <section className="mx-auto w-full max-w-5xl px-4 pb-20 md:px-6">
          <div className="space-y-12" data-testid="changelog-list">
            {changelogEntries.map((entry, index) => {
              const content = getChangelogContent(entry, locale);
              const copied = copiedVersion === entry.meta.version;
              const permalinkLabel = copy.permalinkLabel.replace("{version}", entry.meta.version);
              return (
                <article
                  className={
                    index === changelogEntries.length - 1
                      ? "relative grid scroll-mt-36 gap-5 pb-12 md:grid-cols-[10rem_1fr] md:scroll-mt-24"
                      : "relative grid scroll-mt-36 gap-5 border-border border-b pb-12 md:grid-cols-[10rem_1fr] md:scroll-mt-24"
                  }
                  data-release-version={entry.meta.version}
                  id={entry.meta.version}
                  key={entry.meta.version}
                >
                  <div className="space-y-3">
                    <div className="flex items-center gap-1.5">
                      <p className="inline-flex rounded-md border border-border bg-muted/40 px-2 py-1 font-mono text-muted-foreground text-xs">
                        {entry.meta.version}
                      </p>
                      <a
                        aria-label={copied ? copy.permalinkCopied : permalinkLabel}
                        className="grid h-7 w-7 place-items-center rounded-full text-muted-foreground hover:bg-muted hover:text-foreground"
                        href={`#${entry.meta.version}`}
                        onClick={() => void copyPermalink(entry.meta.version)}
                        title={copied ? copy.permalinkCopied : permalinkLabel}
                      >
                        {copied ? <Check size={14} weight="bold" /> : <LinkSimple size={14} />}
                      </a>
                    </div>
                    <p className="text-muted-foreground text-sm">
                      {new Intl.DateTimeFormat(localeDateFormat[locale], {
                        day: "numeric",
                        month: "long",
                        timeZone: "UTC",
                        year: "numeric",
                      }).format(new Date(`${entry.meta.date}T00:00:00Z`))}
                    </p>
                  </div>
                  <div>
                    <h2
                      className="font-serif text-3xl leading-tight tracking-normal"
                      lang={content.lang}
                    >
                      {content.title}
                    </h2>
                    <div
                      className="mt-5 prose prose-sm max-w-none prose-li:text-muted-foreground prose-p:text-muted-foreground prose-strong:text-foreground"
                      lang={content.lang}
                    >
                      <ReactMarkdown>{content.body}</ReactMarkdown>
                    </div>
                    {entry.story ? (
                      <ChangelogStory eager={index === 0} story={entry.story} />
                    ) : null}
                  </div>
                </article>
              );
            })}
          </div>
        </section>
      </main>
      <PublicFooter />
    </div>
  );
}
