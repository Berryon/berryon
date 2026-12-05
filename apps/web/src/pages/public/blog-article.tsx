import type { MetaFunction } from "react-router";
import { useLocation } from "react-router";
import { CdnImage } from "@/components/common/cdn-image";
import { PublicFooter } from "@/components/layout/public-footer";
import { PublicHeader } from "@/components/layout/public-header";
import { CopyPromptButton } from "@/components/public/copy-prompt-button";
import { Button } from "@/components/ui/button";
import { createPublicPageMeta } from "@/lib/public-page-meta";
import {
  type BlogImage,
  type BlogSection,
  blogPosts,
  getBlogPost,
} from "../../../marketing/data/blog/posts";
import { marketingAssetUrl } from "../../../marketing/lib/marketing-assets";
import { SITE_BASE_URL } from "../../../marketing/lib/routes";

export const handle = { indexable: true };

const fallbackPost = blogPosts[0];

const IMAGE_ASPECT_CLASS: Record<NonNullable<BlogImage["aspectRatio"]>, string> = {
  "16/9": "aspect-[16/9]",
  "4/3": "aspect-[4/3]",
  "3/2": "aspect-[3/2]",
  "1/1": "aspect-square",
  "3/4": "aspect-[3/4]",
  "4/5": "aspect-[4/5]",
};

function slugFromPath(pathname: string): string {
  const parts = pathname.split("/").filter(Boolean);
  return parts[parts.length - 1] ?? "";
}

export const meta: MetaFunction = (args) => {
  const post = getBlogPost(slugFromPath(args.location.pathname)) ?? fallbackPost;
  return createPublicPageMeta({
    availableLocales: ["en"],
    canonicalPath: `/blog/${post.slug}`,
    description: post.description,
    imagePath: post.cover,
    title: `${post.title} | Berryon`,
  })(args);
};

function BlogSectionBlocks({ section }: { section: BlogSection }) {
  return (
    <>
      {section.image ? (
        <figure className="mt-6">
          <CdnImage
            alt={section.image.alt}
            className={`${IMAGE_ASPECT_CLASS[section.image.aspectRatio ?? "16/9"]} w-full rounded-xl border border-border bg-muted/30 object-cover`}
            loading="lazy"
            src={marketingAssetUrl(section.image.src)}
          />
          {section.image.caption ? (
            <figcaption className="mt-2.5 text-xs leading-5 text-muted-foreground">
              {section.image.caption}
            </figcaption>
          ) : null}
        </figure>
      ) : null}

      {section.comparison ? (
        <figure className="mt-6" data-testid="blog-comparison">
          <div className="grid gap-3 sm:grid-cols-2">
            {[section.comparison.before, section.comparison.after].map((side) => (
              <div
                className="overflow-hidden rounded-xl border border-border bg-muted/20"
                key={side.src}
              >
                <CdnImage
                  alt={side.alt}
                  className="aspect-[4/3] w-full object-cover"
                  loading="lazy"
                  src={marketingAssetUrl(side.src)}
                />
                <p className="border-t border-border px-3 py-2 text-xs font-medium text-foreground">
                  {side.label}
                </p>
              </div>
            ))}
          </div>
          {section.comparison.caption ? (
            <figcaption className="mt-2.5 text-xs leading-5 text-muted-foreground">
              {section.comparison.caption}
            </figcaption>
          ) : null}
        </figure>
      ) : null}

      {section.promptCard ? (
        <div
          className="mt-6 rounded-xl border border-border bg-muted/30 p-4 md:p-5"
          data-testid="blog-prompt-card"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
              <span className="font-medium text-foreground">{section.promptCard.label}</span>
              {section.promptCard.model ? <span>· {section.promptCard.model}</span> : null}
              {section.promptCard.params ? <span>· {section.promptCard.params}</span> : null}
            </div>
            <CopyPromptButton label="Copy prompt" locale="en" text={section.promptCard.prompt} />
          </div>
          <p className="mt-3 rounded-lg border border-border/70 bg-background/80 p-3.5 font-mono text-xs leading-6 text-foreground">
            {section.promptCard.prompt}
          </p>
          {section.promptCard.note ? (
            <p className="mt-2.5 text-xs leading-5 text-muted-foreground">
              {section.promptCard.note}
            </p>
          ) : null}
        </div>
      ) : null}

      {section.table ? (
        <div
          className="mt-6 overflow-x-auto rounded-xl border border-border"
          data-testid="blog-table"
        >
          <table className="w-full border-collapse text-left text-sm">
            {section.table.caption ? (
              <caption className="sr-only">{section.table.caption}</caption>
            ) : null}
            <thead className="border-b border-border bg-muted/40">
              <tr>
                {section.table.headers.map((header) => (
                  <th className="px-4 py-3 font-medium text-foreground" key={header} scope="col">
                    {header}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {section.table.rows.map((row) => (
                <tr key={row.join("|")}>
                  {row.map((cell, cellIndex) => (
                    <td
                      className={
                        cellIndex === 0
                          ? "px-4 py-3 align-top font-medium text-foreground"
                          : "px-4 py-3 align-top text-muted-foreground leading-6"
                      }
                      key={`${section.table?.headers[cellIndex] ?? "cell"}-${cell}`}
                    >
                      {cell}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : null}

      {section.callout ? (
        <aside
          className="mt-6 rounded-r-xl border-l-2 border-foreground/35 bg-muted/35 px-4 py-3.5"
          data-testid="blog-callout"
        >
          <p className="text-xs font-semibold uppercase tracking-[0.12em] text-foreground">
            {section.callout.label}
          </p>
          <p className="mt-1.5 text-sm leading-6 text-muted-foreground">{section.callout.body}</p>
        </aside>
      ) : null}
    </>
  );
}

export default function BlogArticlePage() {
  const { pathname } = useLocation();
  const post = getBlogPost(slugFromPath(pathname)) ?? fallbackPost;
  const canonical = `${SITE_BASE_URL}/blog/${post.slug}`;
  const articleJsonLd = {
    "@context": "https://schema.org",
    "@type": "Article",
    headline: post.title,
    description: post.description,
    datePublished: post.date,
    dateModified: post.date,
    image: [marketingAssetUrl(post.cover)],
    author: post.author
      ? { "@type": "Person", name: post.author.name, jobTitle: post.author.role }
      : { "@type": "Organization", name: "Berryon" },
    publisher: { "@type": "Organization", name: "Berryon" },
    mainEntityOfPage: canonical,
  };
  const cta = post.cta ?? {
    heading: "Try this workflow in Berryon",
    body: "Compare models, iterate on approved references, and keep every version side by side on one infinite canvas.",
    primaryLabel: "Open the canvas",
    primaryHref: "/app",
    secondaryLabel: "Browse all models",
    secondaryHref: "/tools",
  };

  return (
    <div className="min-h-screen text-foreground">
      <PublicHeader locale="en" />
      <main id="main-content" tabIndex={-1} data-testid="blog-article">
        <script
          // biome-ignore lint/security/noDangerouslySetInnerHtml: static structured page data
          dangerouslySetInnerHTML={{
            __html: JSON.stringify(articleJsonLd).replaceAll("<", "\\u003c"),
          }}
          type="application/ld+json"
        />
        <article className="mx-auto max-w-3xl px-4 pt-12 md:px-6 md:pt-16">
          <p className="text-sm text-muted-foreground">
            <a className="underline underline-offset-4" href="/blog">
              Blog
            </a>{" "}
            · {post.category} · {post.date} · {post.readingTime}
          </p>
          <h1 className="mt-4 text-balance font-serif text-4xl leading-tight md:text-5xl">
            {post.title}
          </h1>
          <p className="mt-4 text-pretty text-lg leading-8 text-muted-foreground">
            {post.description}
          </p>
          {post.author || post.testedOn ? (
            <div className="mt-5 flex flex-wrap items-center gap-x-4 gap-y-1.5 border-t border-border pt-4 text-xs text-muted-foreground">
              {post.author ? (
                <span>
                  <strong className="font-medium text-foreground">{post.author.name}</strong> ·{" "}
                  {post.author.role}
                </span>
              ) : null}
              {post.testedOn ? (
                <span className="font-mono text-[11px] text-muted-foreground">
                  Tested: {post.testedOn}
                </span>
              ) : null}
            </div>
          ) : null}
        </article>
        <div className="mx-auto mt-8 max-w-4xl px-4 md:px-6">
          <CdnImage
            alt={post.coverAlt}
            className="aspect-[16/9] w-full rounded-2xl border border-border object-cover"
            fetchPriority="high"
            height={900}
            src={marketingAssetUrl(post.cover)}
            width={1600}
          />
        </div>
        <article className="mx-auto max-w-3xl px-4 py-12 md:px-6">
          {post.sections.map((section, index) => (
            <section className="mt-10 first:mt-0" key={section.heading ?? `section-${index}`}>
              {section.heading ? (
                <h2 className="font-serif text-2xl md:text-3xl">{section.heading}</h2>
              ) : null}
              {section.paragraphs?.map((paragraph) => (
                <p className="mt-3.5 leading-8 text-muted-foreground" key={paragraph}>
                  {paragraph}
                </p>
              ))}
              {section.bullets ? (
                <ul className="mt-4 space-y-2.5">
                  {section.bullets.map((bullet) => (
                    <li className="flex gap-2.5 leading-7 text-muted-foreground" key={bullet}>
                      <span
                        aria-hidden="true"
                        className="mt-2.5 block size-1.5 shrink-0 rounded-full bg-foreground/40"
                      />
                      <span>{bullet}</span>
                    </li>
                  ))}
                </ul>
              ) : null}
              <BlogSectionBlocks section={section} />
            </section>
          ))}
          <div className="mt-12 rounded-2xl border border-border bg-muted/40 p-6">
            <h2 className="font-serif text-2xl">{cta.heading}</h2>
            <p className="mt-2 text-muted-foreground text-sm leading-6">{cta.body}</p>
            <div className="mt-4 flex flex-wrap gap-3">
              <Button asChild>
                <a href={cta.primaryHref}>{cta.primaryLabel}</a>
              </Button>
              {cta.secondaryLabel && cta.secondaryHref ? (
                <Button asChild variant="secondary">
                  <a href={cta.secondaryHref}>{cta.secondaryLabel}</a>
                </Button>
              ) : null}
            </div>
          </div>
          {post.related ? (
            <div className="mt-10 border-t border-border pt-6">
              <h2 className="font-serif text-xl">Related</h2>
              <div className="mt-3 flex flex-wrap gap-x-6 gap-y-2 text-sm underline underline-offset-4">
                {post.related.map(([label, href]) => (
                  <a href={href} key={href}>
                    {label}
                  </a>
                ))}
              </div>
            </div>
          ) : null}
          <div className="mt-10 border-t border-border pt-6" data-testid="blog-more-articles">
            <h2 className="font-serif text-xl">More from the Berryon blog</h2>
            <div className="mt-4 grid gap-4 sm:grid-cols-3">
              {[
                ...blogPosts.filter(
                  (candidate) =>
                    candidate.slug !== post.slug && candidate.category === post.category,
                ),
                ...blogPosts.filter(
                  (candidate) =>
                    candidate.slug !== post.slug && candidate.category !== post.category,
                ),
              ]
                .slice(0, 3)
                .map((candidate) => (
                  <a
                    className="rounded-xl border border-border p-4 transition-colors hover:bg-muted/40"
                    href={`/blog/${candidate.slug}`}
                    key={candidate.slug}
                  >
                    <p className="text-[11px] uppercase tracking-[0.14em] text-muted-foreground">
                      {candidate.category}
                    </p>
                    <p className="mt-1.5 font-medium text-sm leading-5">{candidate.title}</p>
                    <p className="mt-1.5 text-xs text-muted-foreground">{candidate.date}</p>
                  </a>
                ))}
            </div>
          </div>
        </article>
      </main>
      <PublicFooter />
    </div>
  );
}
