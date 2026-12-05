import { type MetaFunction, useLocation } from "react-router";
import { PublicFooter } from "@/components/layout/public-footer";
import { PublicHeader } from "@/components/layout/public-header";
import {
  getLocalizedCanonical,
  getLocalizedPublicPath,
  getPublicLocale,
} from "@/lib/public-locale";
import { createPublicPageMeta } from "@/lib/public-page-meta";
import { SocialImagePacks } from "../../../marketing/components/marketing/SocialImagePacks";
import { socialImageCopy } from "../../../marketing/data/locales/social-image-packs";
import {
  SOCIAL_IMAGE_ROUTE,
  socialPlatforms,
  socialPresets,
} from "../../../marketing/data/social-image-presets";

export const handle = { indexable: true };
export const meta: MetaFunction = (args) => {
  const copy = socialImageCopy[getPublicLocale(args.location.pathname)];
  return createPublicPageMeta({
    canonicalPath: SOCIAL_IMAGE_ROUTE,
    title: copy.seoTitle,
    description: copy.description,
  })(args);
};

export default function SocialMediaImageResizer() {
  const { pathname } = useLocation();
  const locale = getPublicLocale(pathname);
  const copy = socialImageCopy[locale];
  const schema = [
    {
      "@context": "https://schema.org",
      "@type": "SoftwareApplication",
      name: copy.shortTitle,
      applicationCategory: "MultimediaApplication",
      operatingSystem: "Web browser",
      url: getLocalizedCanonical(SOCIAL_IMAGE_ROUTE, pathname),
      description: copy.description,
      offers: { "@type": "Offer", price: "0", priceCurrency: "USD" },
    },
    {
      "@context": "https://schema.org",
      "@type": "FAQPage",
      mainEntity: copy.faqs.map(([question, answer]) => ({
        "@type": "Question",
        name: question,
        acceptedAnswer: { "@type": "Answer", text: answer },
      })),
    },
  ];
  return (
    <div className="min-h-screen text-foreground">
      <PublicHeader />
      <main id="main-content" tabIndex={-1}>
        <script type="application/ld+json">
          {JSON.stringify(schema).replace(/</g, "\\u003c")}
        </script>
        <section className="mx-auto w-full max-w-352 px-4 pt-10 pb-10 md:px-6 md:pt-16">
          <a
            className="text-xs text-muted-foreground hover:underline"
            href={getLocalizedPublicPath("/image-tools", locale)}
          >
            ← {copy.related}
          </a>
          <p className="mt-8 text-xs font-medium tracking-widest text-muted-foreground">
            {copy.eyebrow}
          </p>
          <h1 className="mt-4 max-w-4xl font-serif text-4xl leading-tight md:text-6xl">
            {copy.title}
          </h1>
          <p className="mt-4 max-w-2xl text-muted-foreground leading-7">{copy.description}</p>
          <p className="mt-5 text-xs text-muted-foreground">{copy.privacy}</p>
        </section>
        <div className="mx-auto w-full max-w-352 px-4 pb-16 md:px-6">
          <SocialImagePacks locale={locale} />
        </div>
        <section className="mx-auto w-full max-w-352 border-border border-t px-4 py-14 md:px-6">
          <h2 className="font-serif text-3xl">{copy.howTitle}</h2>
          <ol className="mt-6 grid gap-5 md:grid-cols-3">
            {copy.how.map((step, index) => (
              <li className="border-border border-t pt-4" key={step}>
                <span className="font-mono text-sm text-muted-foreground">0{index + 1}</span>
                <p className="mt-3 text-sm leading-6">{step}</p>
              </li>
            ))}
          </ol>
          <h2 className="mt-14 font-serif text-3xl">{copy.sizeTitle}</h2>
          <p className="mt-4 max-w-3xl text-sm leading-6 text-muted-foreground">
            {copy.presetNote}
          </p>
          <div className="mt-6 grid gap-x-8 md:grid-cols-2 lg:grid-cols-3">
            {socialPlatforms.map((platform) => (
              <article className="border-border border-t py-5" key={platform.id}>
                <h3 className="font-semibold">{platform.name}</h3>
                <ul className="my-3 space-y-2 text-sm text-muted-foreground">
                  {socialPresets
                    .filter((p) => p.platform === platform.id)
                    .map((p) => (
                      <li key={p.id}>
                        {copy[p.placement]} · {p.ratio} · {p.width} × {p.height}
                      </li>
                    ))}
                </ul>
                {platform.source && (
                  <a
                    className="text-xs underline underline-offset-4"
                    href={platform.source}
                    target="_blank"
                    rel="noreferrer"
                  >
                    {copy.source} ↗
                  </a>
                )}
              </article>
            ))}
          </div>
        </section>
        <section className="mx-auto grid w-full max-w-352 gap-10 px-4 pb-20 md:grid-cols-[1fr_2fr] md:px-6">
          <h2 className="font-serif text-3xl">FAQ</h2>
          <div className="divide-y divide-border border-border border-t">
            {copy.faqs.map(([question, answer]) => (
              <details className="py-5" key={question}>
                <summary className="cursor-pointer font-medium">{question}</summary>
                <p className="mt-3 text-sm leading-6 text-muted-foreground">{answer}</p>
              </details>
            ))}
          </div>
        </section>
        <section className="mx-auto w-full max-w-352 px-4 pb-16 md:px-6">
          <a
            href={getLocalizedPublicPath("/image-tools", locale)}
            className="block border-border border-t pt-6"
          >
            <h2 className="font-serif text-2xl">{copy.related} →</h2>
            <p className="mt-2 text-sm text-muted-foreground">{copy.relatedBody}</p>
          </a>
        </section>
      </main>
      <PublicFooter />
    </div>
  );
}
