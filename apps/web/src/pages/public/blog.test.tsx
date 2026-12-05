import assert from "node:assert/strict";
import test from "node:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { MemoryRouter } from "react-router";
import { blogPosts } from "../../../marketing/data/blog/posts";
import { marketingAssetUrl } from "../../../marketing/lib/marketing-assets";
import BlogPage, { meta as blogMeta } from "./blog";
import BlogArticlePage, { meta as articleMeta } from "./blog-article";

function escaped(value: string) {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#x27;");
}

function render(page: "hub" | string) {
  const element = page === "hub" ? createElement(BlogPage) : createElement(BlogArticlePage);
  return renderToStaticMarkup(
    createElement(MemoryRouter, { initialEntries: [page === "hub" ? "/blog" : page] }, element),
  );
}

test("blog hub lists every post and links to the article routes", () => {
  const html = render("hub");
  assert.match(html, /<h1[^>]*>\s*The Berryon blog\s*<\/h1>/);
  for (const post of blogPosts) {
    assert.ok(html.includes(`href="/blog/${post.slug}"`), post.slug);
    assert.ok(html.includes(post.title), post.title);
    assert.ok(html.includes(marketingAssetUrl(post.cover)), post.cover);
  }
  assert.equal((html.match(/type="application\/ld\+json"/g) ?? []).length, 1);
  assert.ok(html.includes('"@type":"Blog"'));
  const metadata =
    blogMeta({ location: { pathname: "/blog" } } as Parameters<typeof blogMeta>[0]) ?? [];
  assert.ok(JSON.stringify(metadata).includes('"canonical","href":"https://berryon.ai/blog"'));
});

test("each article renders title, cover, sections and JSON-LD", () => {
  for (const post of blogPosts) {
    const route = `/blog/${post.slug}`;
    const html = render(route);
    assert.ok(html.includes(escaped(post.title)), post.slug);
    assert.ok(html.includes(marketingAssetUrl(post.cover)), post.slug);
    for (const section of post.sections) {
      if (section.heading)
        assert.ok(html.includes(escaped(section.heading)), `${post.slug}: ${section.heading}`);
      if (section.image)
        assert.ok(html.includes(marketingAssetUrl(section.image.src)), `${post.slug}: image`);
      if (section.comparison) {
        assert.ok(
          html.includes(marketingAssetUrl(section.comparison.before.src)),
          `${post.slug}: comparison before`,
        );
        assert.ok(
          html.includes(marketingAssetUrl(section.comparison.after.src)),
          `${post.slug}: comparison after`,
        );
      }
      if (section.promptCard)
        assert.ok(html.includes('data-testid="blog-prompt-card"'), `${post.slug}: promptCard`);
      if (section.table)
        assert.ok(html.includes('data-testid="blog-table"'), `${post.slug}: table`);
      if (section.callout)
        assert.ok(html.includes('data-testid="blog-callout"'), `${post.slug}: callout`);
    }
    assert.equal((html.match(/type="application\/ld\+json"/g) ?? []).length, 1);
    assert.ok(html.includes('"@type":"Article"'));
    if (post.author) {
      assert.ok(html.includes(post.author.name), `${post.slug}: author`);
    }
    for (const [label, href] of post.related ?? []) {
      assert.ok(html.includes(`href="${href}"`), `${post.slug}: ${label}`);
    }
    const metadata =
      articleMeta({ location: { pathname: route } } as Parameters<typeof articleMeta>[0]) ?? [];
    const serialized = JSON.stringify(metadata);
    assert.ok(
      serialized.includes(`"canonical","href":"https://berryon.ai/blog/${post.slug}"`),
      post.slug,
    );
    assert.ok(serialized.includes(marketingAssetUrl(post.cover)), post.slug);
    assert.ok(serialized.includes(post.title), post.slug);
  }
});
