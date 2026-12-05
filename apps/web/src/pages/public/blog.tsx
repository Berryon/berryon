import type { MetaFunction } from "react-router";
import { CdnImage } from "@/components/common/cdn-image";
import { PublicFooter } from "@/components/layout/public-footer";
import { PublicHeader } from "@/components/layout/public-header";
import { createPublicPageMeta } from "@/lib/public-page-meta";
import { blogPosts } from "../../../marketing/data/blog/posts";
import { marketingAssetUrl } from "../../../marketing/lib/marketing-assets";
import { SITE_BASE_URL } from "../../../marketing/lib/routes";

export const handle = { indexable: true };

const route = "/blog";
const canonical = `${SITE_BASE_URL}${route}`;

export const meta: MetaFunction = (args) =>
  createPublicPageMeta({
    availableLocales: ["en"],
    canonicalPath: route,
    description:
      "Practical guides to AI image and video generation: animated GIFs, SVG and transparent formats, two-photo trend clips, and model selection.",
    imagePath: blogPosts[0]?.cover ?? "/gpt-image-2-6/og.webp",
    title: "Berryon blog: AI image and video guides | Berryon",
  })(args);

function categorySlug(category: string): string {
  return category
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");
}

export default function BlogPage() {
  const categories = [...new Set(blogPosts.map((post) => post.category))];
  const blogJsonLd = {
    "@context": "https://schema.org",
    "@type": "Blog",
    name: "Berryon blog",
    url: canonical,
    description: "Practical guides to AI image and video generation from the Berryon team.",
    blogPost: blogPosts.map((post) => ({
      "@type": "BlogPosting",
      headline: post.title,
      datePublished: post.date,
      url: `${SITE_BASE_URL}/blog/${post.slug}`,
      description: post.description,
    })),
  };

  return (
    <div className="min-h-screen text-foreground">
      <PublicHeader locale="en" />
      <main id="main-content" tabIndex={-1} data-testid="blog-index">
        <script
          // biome-ignore lint/security/noDangerouslySetInnerHtml: static structured page data
          dangerouslySetInnerHTML={{
            __html: JSON.stringify(blogJsonLd).replaceAll("<", "\\u003c"),
          }}
          type="application/ld+json"
        />
        <section className="mx-auto max-w-5xl px-4 pt-12 md:px-6 md:pt-16">
          <p className="text-sm text-muted-foreground">Guides · Tutorials · Trends</p>
          <h1 className="mt-3 text-balance font-serif text-4xl leading-tight md:text-6xl">
            The Berryon blog
          </h1>
          <p className="mt-4 max-w-2xl text-pretty text-lg leading-8 text-muted-foreground">
            Field notes from the team building Berryon: real model tests, prompt breakdowns, and
            honest workflow tradeoffs across stills, typography, and short video.
          </p>
          <nav
            aria-label="Blog topics"
            className="mt-6 flex flex-wrap gap-2 border-t border-border pt-5"
          >
            {categories.map((category) => (
              <a
                className="rounded-full border border-border px-3.5 py-1.5 text-xs text-muted-foreground transition-colors hover:border-foreground hover:text-foreground"
                href={`#topic-${categorySlug(category)}`}
                key={category}
              >
                {category}
              </a>
            ))}
          </nav>
        </section>

        <section className="mx-auto max-w-6xl px-4 py-12 md:px-6">
          <div className="grid gap-8 md:grid-cols-2">
            {blogPosts.map((post, index) => (
              <article
                className={index === 0 ? "md:col-span-2" : undefined}
                key={post.slug}
                data-testid="blog-card"
              >
                <a
                  className="group block overflow-hidden rounded-2xl border border-border transition-colors hover:bg-muted/40"
                  href={`/blog/${post.slug}`}
                >
                  <div className={index === 0 ? "grid md:grid-cols-2" : undefined}>
                    <CdnImage
                      alt={post.coverAlt}
                      className="aspect-[16/10] w-full object-cover"
                      decoding="async"
                      fetchPriority={index === 0 ? "high" : undefined}
                      height={800}
                      loading={index === 0 ? undefined : "lazy"}
                      src={marketingAssetUrl(post.cover)}
                      width={1280}
                    />
                    <div className="p-5 md:p-6">
                      <p className="text-muted-foreground text-xs uppercase tracking-[0.16em]">
                        {post.category} · {post.date} · {post.readingTime}
                      </p>
                      <h2
                        className={
                          index === 0
                            ? "mt-3 font-serif text-2xl md:text-3xl"
                            : "mt-3 font-serif text-2xl"
                        }
                      >
                        {post.title}
                      </h2>
                      <p className="mt-3 text-muted-foreground text-sm leading-6">
                        {post.description}
                      </p>
                      <span className="mt-4 inline-block text-sm font-medium underline underline-offset-4">
                        Read the guide
                      </span>
                    </div>
                  </div>
                </a>
              </article>
            ))}
          </div>
        </section>

        <section
          aria-labelledby="blog-archive-title"
          className="mx-auto max-w-6xl border-t border-border px-4 py-12 md:px-6"
          data-testid="blog-topic-archive"
        >
          <h2 className="font-serif text-2xl md:text-3xl" id="blog-archive-title">
            Browse by topic
          </h2>
          <div className="mt-8 grid gap-8 md:grid-cols-2 lg:grid-cols-3">
            {categories.map((category) => {
              const posts = blogPosts.filter((post) => post.category === category);
              return (
                <div
                  className="scroll-mt-24 rounded-2xl border border-border p-5"
                  id={`topic-${categorySlug(category)}`}
                  key={category}
                >
                  <h3 className="font-medium text-xs uppercase tracking-[0.16em] text-muted-foreground">
                    {category} ({posts.length})
                  </h3>
                  <ul className="mt-4 space-y-3">
                    {posts.map((post) => (
                      <li
                        className="border-t border-border/60 pt-3 first:border-t-0 first:pt-0"
                        key={post.slug}
                      >
                        <a
                          className="block text-sm font-medium leading-6 hover:underline underline-offset-4"
                          href={`/blog/${post.slug}`}
                        >
                          {post.title}
                        </a>
                        <p className="mt-0.5 text-xs text-muted-foreground">{post.date}</p>
                      </li>
                    ))}
                  </ul>
                </div>
              );
            })}
          </div>
        </section>
      </main>
      <PublicFooter />
    </div>
  );
}
