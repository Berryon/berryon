import { type MetaFunction, useLocation } from "react-router";
import { PublicFooter } from "@/components/layout/public-footer";
import { PublicHeader } from "@/components/layout/public-header";
import { getPublicLocale } from "@/lib/public-locale";
import { createPublicPageMeta } from "@/lib/public-page-meta";
import { seedance25PageLocales } from "../../../marketing/data/locales/seedance-2-5";
import { getSeedanceComparisonCopy } from "../../../marketing/data/locales/seedance-comparison";
import { seedanceComparisons } from "../../../marketing/data/seedance-comparison";
import { getLocalizedPath } from "../../../marketing/lib/i18n";
export const handle = { indexable: true };
export const meta: MetaFunction = (args) => {
  const copy = getSeedanceComparisonCopy(getPublicLocale(args.location.pathname));
  return createPublicPageMeta({
    canonicalPath: "/seedance-2-5-vs-2-0",
    title: copy.title,
    description: copy.description,
    imagePath: seedanceComparisons[0].videos[1].poster,
    availableLocales: seedance25PageLocales,
  })(args);
};
function videosIn(button: HTMLButtonElement) {
  return [...(button.closest("section")?.querySelectorAll("video") ?? [])];
}
function seek(button: HTMLButtonElement, time: number) {
  const videos = videosIn(button);
  for (const video of videos) {
    video.pause();
    video.currentTime = time;
  }
  return videos;
}
export default function SeedanceComparisonPage() {
  const locale = getPublicLocale(useLocation().pathname);
  const copy = getSeedanceComparisonCopy(locale);
  return (
    <div className="min-h-screen text-foreground">
      <PublicHeader />
      <main id="main-content" tabIndex={-1} className="mx-auto max-w-[88rem] px-5 py-14 md:px-8">
        <p className="text-xs font-bold tracking-[0.16em] text-muted-foreground">{copy.eyebrow}</p>
        <h1 className="mt-5 max-w-5xl font-serif text-4xl tracking-tight leading-tight md:text-6xl">
          {copy.heading}
        </h1>
        <p className="mt-6 max-w-3xl text-base leading-8 text-muted-foreground">{copy.intro}</p>
        <a
          className="mt-6 inline-block rounded-full bg-black px-6 py-3 text-sm text-white"
          href={getLocalizedPath("/seedance-2-5", locale)}
        >
          {copy.cta}
        </a>
        <p className="mt-8 text-xs text-muted-foreground">{copy.meta}</p>
        {seedanceComparisons.map((item) => {
          const content = copy.cases[item.id];
          return (
            <section key={item.id} className="mt-12 border-t border-black/10 pt-9" data-comparison>
              <h2 className="font-serif text-3xl md:text-4xl">{content.title}</h2>
              <p className="mt-4 max-w-3xl text-sm leading-7 text-muted-foreground">
                {content.brief}
              </p>
              <div className="mt-7 grid gap-5 md:grid-cols-2">
                {item.videos.map((video) => (
                  <figure key={video.model}>
                    <figcaption className="mb-3 text-sm font-semibold">
                      Seedance {video.model}
                    </figcaption>
                    <video
                      className="aspect-video w-full rounded-lg bg-black"
                      aria-label={`${content.title} — Seedance ${video.model}`}
                      src={video.src}
                      poster={video.poster}
                      controls
                      playsInline
                      muted
                      preload="none"
                    />
                  </figure>
                ))}
              </div>
              <div className="mt-4 flex flex-wrap gap-3">
                <button
                  type="button"
                  data-play
                  onClick={async (event) => {
                    const videos = seek(event.currentTarget, 0);
                    try {
                      await Promise.all(videos.map((video) => video.play()));
                    } catch {
                      for (const video of videos) video.pause();
                    }
                  }}
                  className="rounded-full border border-black/15 px-4 py-2 text-sm"
                >
                  {copy.play}
                </button>
                <button
                  type="button"
                  data-pause
                  onClick={(event) => {
                    for (const video of videosIn(event.currentTarget)) video.pause();
                  }}
                  className="rounded-full border border-black/15 px-4 py-2 text-sm"
                >
                  {copy.pause}
                </button>
              </div>
              <div className="mt-7 grid gap-6 lg:grid-cols-[1fr_2fr]">
                <h3 className="max-w-sm font-serif text-2xl leading-snug">{content.verdict}</h3>
                <div className="divide-y divide-black/10">
                  {content.checks.map((check) => (
                    <div key={check.time} className="pb-5 pt-4 first:pt-0">
                      <button
                        type="button"
                        data-seek={check.time}
                        onClick={(event) => seek(event.currentTarget, check.time)}
                        aria-label={`${copy.jump} ${check.label}`}
                        className="rounded-full bg-black/[0.05] px-3 py-1.5 text-xs font-semibold underline underline-offset-4"
                      >
                        {check.label} ↗
                      </button>
                      <p className="mt-3 text-sm leading-7 text-muted-foreground">{check.text}</p>
                    </div>
                  ))}
                </div>
              </div>
              <details className="mt-5 rounded-xl bg-black/[0.025] px-5 py-4">
                <summary className="cursor-pointer text-sm font-medium">{copy.prompt}</summary>
                <p
                  lang="en"
                  className="mt-4 max-w-5xl whitespace-pre-line text-sm leading-7 text-muted-foreground"
                >
                  {item.prompt}
                </p>
              </details>
            </section>
          );
        })}
        <section className="mt-16 border-t border-black/10 pt-9">
          <h2 className="font-serif text-3xl">{copy.tableTitle}</h2>
          <div className="mt-6 overflow-x-auto">
            <table className="w-full min-w-[34rem] text-left text-sm">
              <thead>
                <tr>
                  {copy.tableHead.map((h) => (
                    <th key={h} scope="col" className="border-b border-black/15 py-4 pr-5">
                      {h}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {copy.tableRows.map((row) => (
                  <tr key={row[0]}>
                    {row.map((cell, index) =>
                      index === 0 ? (
                        <th
                          key={cell}
                          scope="row"
                          className="border-b border-black/10 py-4 pr-5 font-medium"
                        >
                          {cell}
                        </th>
                      ) : (
                        <td
                          key={cell}
                          className="border-b border-black/10 py-4 pr-5 text-muted-foreground"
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
          <p className="mt-5 max-w-4xl text-xs leading-6 text-muted-foreground">{copy.limits}</p>
          <p className="mt-5 max-w-4xl text-xs leading-6 text-muted-foreground">
            {copy.provenance}
          </p>
          <a
            href="https://lumiying.com/resource/seedance-2-0-vs-seedance-2-5"
            target="_blank"
            rel="noreferrer"
            className="mt-3 inline-block text-xs underline"
          >
            {copy.source}
          </a>
          <p className="mt-4 text-xs text-muted-foreground">
            {copy.official}{" "}
            <a
              className="underline"
              href="https://seed.bytedance.com/en/blog/one-take-creation-flexible-referencing-introducing-seedance-2-5"
            >
              Seedance 2.5 ↗
            </a>{" "}
            ·{" "}
            <a
              className="underline"
              href="https://seed.bytedance.com/en/blog/seedance-2-0-official-launch"
            >
              Seedance 2.0 ↗
            </a>
          </p>
        </section>
      </main>
      <PublicFooter />
    </div>
  );
}
