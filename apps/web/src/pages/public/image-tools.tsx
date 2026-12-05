import { type MetaFunction, useLocation } from "react-router";
import { CdnImage } from "@/components/common/cdn-image";
import { PublicFooter } from "@/components/layout/public-footer";
import { PublicHeader } from "@/components/layout/public-header";
import { getLocalizedPublicPath, getPublicLocale } from "@/lib/public-locale";
import { createPublicPageMeta } from "@/lib/public-page-meta";
import { ImageToolsApp } from "../../../marketing/components/marketing/ImageToolsApp";
import { browserImageToolPages } from "../../../marketing/data/browser-image-tools";
import { designStyleCollection } from "../../../marketing/data/design-style-collection";
import {
  beforeAfterAssets,
  beforeAfterCopy,
  beforeAfterRoute,
} from "../../../marketing/data/locales/before-after";
import { pageCopy } from "../../../marketing/data/locales/pages";
import { socialImageCopy } from "../../../marketing/data/locales/social-image-packs";
import {
  localToolDirectoryCopy,
  utilityDiscoveryCopy,
} from "../../../marketing/data/locales/tool-discovery-utilities";
import { SOCIAL_IMAGE_ROUTE } from "../../../marketing/data/social-image-presets";

const canonicalPath = "/image-tools";

export const handle = { indexable: true };
export const meta: MetaFunction = (args) => {
  const copy = pageCopy[getPublicLocale(args.location.pathname)].imageTools;
  return createPublicPageMeta({
    canonicalPath,
    description: copy.seo.description,
    title: copy.seo.title,
  })(args);
};

export default function ImageToolsPage() {
  const locale = getPublicLocale(useLocation().pathname);
  const copy = pageCopy[locale].imageTools;
  const directoryCopy = localToolDirectoryCopy[locale];
  return (
    <div className="min-h-screen text-foreground">
      <PublicHeader />
      <main id="main-content" tabIndex={-1}>
        <section className="mx-auto w-full max-w-352 px-4 py-16 md:px-6 md:py-20">
          <div className="grid gap-10 lg:grid-cols-[minmax(0,0.72fr)_minmax(20rem,0.38fr)] lg:items-end">
            <div>
              <p className="font-bold text-[0.68rem] text-muted-foreground tracking-[0.2em]">
                {copy.eyebrow}
              </p>
              <h1 className="mt-5 max-w-4xl font-serif text-5xl leading-[0.92] tracking-normal md:text-7xl">
                {copy.title}
              </h1>
              <p className="mt-6 max-w-2xl text-muted-foreground leading-7">{copy.body}</p>
            </div>

            <aside className="border-border/75 border-y py-5">
              <p className="font-bold text-[0.68rem] text-muted-foreground tracking-[0.18em]">
                {copy.asideEyebrow}
              </p>
              <div className="mt-4 space-y-3 text-sm">
                {copy.rows.map(([label, value], index) => (
                  <div
                    className={
                      index < copy.rows.length - 1
                        ? "flex items-center justify-between gap-4 border-border border-b pb-3"
                        : "flex items-center justify-between gap-4"
                    }
                    key={label}
                  >
                    <span className="text-muted-foreground">{label}</span>
                    {index === copy.rows.length - 1 ? (
                      <a className="font-medium hover:underline" href="/canvas/new">
                        {value}
                      </a>
                    ) : (
                      <span className="font-medium">{value}</span>
                    )}
                  </div>
                ))}
              </div>
            </aside>
          </div>
        </section>

        <ImageToolsApp locale={locale} />

        <section className="mx-auto w-full max-w-352 px-4 pb-20 md:px-6">
          <div className="border-border border-t pt-14">
            <h2 className="mt-3 font-serif text-4xl">{directoryCopy.title}</h2>
            <p className="mt-4 max-w-2xl text-muted-foreground leading-7">{directoryCopy.body}</p>
            <a
              className="mt-4 inline-block text-sm underline underline-offset-4"
              href={getLocalizedPublicPath("/tools", locale)}
            >
              {directoryCopy.all}
            </a>

            <div className="mt-6 grid border-border/75 border-t md:grid-cols-2 xl:grid-cols-3">
              <a
                className="border-b border-border/75 py-5 md:px-5"
                href={getLocalizedPublicPath(beforeAfterRoute, locale)}
              >
                <p className="font-semibold text-sm">{beforeAfterCopy[locale].title}</p>
                <p className="mt-2 text-xs leading-5 text-muted-foreground">
                  {beforeAfterCopy[locale].shortDescription}
                </p>
                <div className="mt-4 grid grid-cols-2 gap-1 overflow-hidden rounded-lg">
                  {[beforeAfterAssets.before, beforeAfterAssets.after].map((src) => (
                    <CdnImage
                      key={src}
                      src={src}
                      width={1000}
                      height={1000}
                      alt=""
                      loading="lazy"
                      className="aspect-[2/1] w-full object-cover"
                    />
                  ))}
                </div>
              </a>
              <a
                className="border-border/75 border-b py-5 transition hover:bg-card/25 focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-foreground/35 md:px-5"
                href={getLocalizedPublicPath(SOCIAL_IMAGE_ROUTE, locale)}
              >
                <p className="font-semibold text-sm">{socialImageCopy[locale].shortTitle}</p>
                <p className="mt-2 text-muted-foreground text-xs leading-5">
                  {socialImageCopy[locale].description}
                </p>
              </a>
              {browserImageToolPages.map((toolPage) => {
                const [title, description] = utilityDiscoveryCopy[locale][toolPage.id];
                return (
                  <a
                    className="border-border/75 border-b py-5 transition hover:bg-card/25 focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-foreground/35 md:px-5 md:not-nth-[2n]:border-r xl:not-nth-[2n]:border-r-0 xl:not-nth-[3n]:border-r"
                    href={getLocalizedPublicPath(toolPage.route, locale)}
                    key={toolPage.id}
                  >
                    <p className="font-semibold text-sm">{title}</p>
                    <p className="mt-2 text-muted-foreground text-xs leading-5">{description}</p>
                  </a>
                );
              })}
              {designStyleCollection
                .filter((tool) => tool.kind === "local")
                .map((tool) => (
                  <a
                    className="border-border/75 border-b py-5 md:px-5"
                    href={getLocalizedPublicPath(tool.route, locale)}
                    key={tool.id}
                  >
                    <p className="font-semibold text-sm">{tool.copy[locale][0]}</p>
                    <p className="mt-2 text-muted-foreground text-xs leading-5">
                      {tool.copy[locale][1]}
                    </p>
                  </a>
                ))}
            </div>
          </div>
        </section>
      </main>
      <PublicFooter />
    </div>
  );
}
