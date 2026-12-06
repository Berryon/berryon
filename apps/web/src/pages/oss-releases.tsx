import { ArrowUpRight, Check, GithubLogo, LinkSimple } from "@phosphor-icons/react";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import ReactMarkdown from "react-markdown";
import { Link, type MetaFunction, useLocation } from "react-router";
import { PublicFooter } from "@/components/layout/public-footer";
import { PublicHeader } from "@/components/layout/public-header";
import { ChangelogStory } from "@/components/public/changelog-story";
import { getPublicLocale } from "@/lib/public-locale";
import { createPublicPageMeta } from "@/lib/public-page-meta";
import { getChangelogContent } from "../../marketing/data/changelog-loader";
import { ossReleaseEntries } from "../../marketing/data/oss-releases";
import { localeDateFormat } from "../../marketing/lib/i18n";

const canonicalPath = "/releases";
const GITHUB_RELEASES_URL = "https://github.com/Berryon/berryon/releases";

type OssReleaseLocale = "en" | "zh-CN";

const releasePageCopy: Record<
  OssReleaseLocale,
  {
    seoTitle: string;
    seoDescription: string;
    eyebrow: string;
    title: string;
    body: string;
    openWorkspace: string;
    githubReleases: string;
    permalinkLabel: string;
    permalinkCopied: string;
  }
> = {
  en: {
    seoTitle: "Releases — Berryon Open Source",
    seoDescription:
      "Release notes and product history for Berryon Open Source: Infinite Design Agent Canvas, Node Flow, BYOK, and self-hosted Docker releases.",
    eyebrow: "OPEN-SOURCE RELEASES",
    title: "Release notes",
    body: "Product milestones and self-hosted release history for Berryon Open Source — covering the Infinite Design Canvas, Design Agent, Node Flow, and BYOK capabilities.",
    openWorkspace: "Open Workspace",
    githubReleases: "GitHub Releases",
    permalinkLabel: "Copy link to {version}",
    permalinkCopied: "Copied",
  },
  "zh-CN": {
    seoTitle: "版本更新 — Berryon 开源版",
    seoDescription:
      "Berryon 开源版更新日志与版本历程：无限设计 Agent 画布、节点工作流、BYOK 与 Docker 自托管版本记录。",
    eyebrow: "开源版本更新",
    title: "更新日志",
    body: "Berryon 开源版的产品里程碑与自托管版本记录，涵盖无限设计画布、Design Agent、节点工作流与 BYOK 能力演进。",
    openWorkspace: "进入工作台",
    githubReleases: "GitHub Releases",
    permalinkLabel: "复制 {version} 链接",
    permalinkCopied: "已复制",
  },
};

function resolveReleaseLocale(pathname: string, i18nLanguage?: string): OssReleaseLocale {
  if (pathname.startsWith("/zh-CN")) return "zh-CN";
  const publicLocale = getPublicLocale(pathname);
  if (publicLocale === "zh-CN") return "zh-CN";
  return i18nLanguage === "zh-CN" ? "zh-CN" : "en";
}

export const handle = { indexable: true };
export const meta: MetaFunction = (args) => {
  const locale = resolveReleaseLocale(args.location.pathname);
  const copy = releasePageCopy[locale];
  return createPublicPageMeta({
    canonicalPath,
    description: copy.seoDescription,
    title: copy.seoTitle,
  })(args);
};

export default function OssReleasesPage() {
  const location = useLocation();
  const { i18n } = useTranslation();
  const locale = resolveReleaseLocale(location.pathname, i18n.resolvedLanguage);
  const copy = releasePageCopy[locale];
  const [copiedVersion, setCopiedVersion] = useState("");

  async function copyPermalink(version: string) {
    try {
      await navigator.clipboard.writeText(
        `${window.location.origin}${location.pathname}#${version}`,
      );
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
            <div className="flex flex-wrap items-center gap-3">
              <Link
                className="inline-flex h-12 items-center justify-center rounded-full bg-primary px-7 font-semibold text-primary-foreground transition hover:-translate-y-0.5"
                to="/canvas/new"
              >
                {copy.openWorkspace}
              </Link>
              <a
                className="inline-flex h-12 items-center justify-center gap-2 rounded-full border border-border bg-card px-5 font-medium text-foreground text-sm transition hover:bg-muted"
                href={GITHUB_RELEASES_URL}
                rel="noopener noreferrer"
                target="_blank"
              >
                <GithubLogo aria-hidden={true} size={17} />
                {copy.githubReleases}
                <ArrowUpRight aria-hidden={true} size={15} />
              </a>
            </div>
          </div>
        </section>

        <section className="mx-auto w-full max-w-5xl px-4 pb-20 md:px-6">
          <div className="space-y-12" data-testid="oss-releases-list">
            {ossReleaseEntries.map((entry, index) => {
              const content = getChangelogContent(entry, locale);
              const copied = copiedVersion === entry.meta.version;
              const permalinkLabel = copy.permalinkLabel.replace("{version}", entry.meta.version);
              return (
                <article
                  className={
                    index === ossReleaseEntries.length - 1
                      ? "relative grid scroll-mt-36 gap-5 pb-12 md:grid-cols-[10rem_1fr] md:scroll-mt-24"
                      : "relative grid scroll-mt-36 gap-5 border-border border-b pb-12 md:grid-cols-[10rem_1fr] md:scroll-mt-24"
                  }
                  data-release-version={entry.meta.version}
                  id={entry.meta.version}
                  key={`${entry.meta.version}-${entry.meta.title}`}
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
