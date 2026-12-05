import {
  ArrowUpRight,
  GitBranch,
  GithubLogo,
  Robot,
  SquaresFour,
  Stack,
  Terminal,
} from "@phosphor-icons/react";
import type { ComponentType } from "react";
import { Link, type MetaFunction, useLocation } from "react-router";
import { PublicFooter } from "@/components/layout/public-footer";
import { PublicHeader } from "@/components/layout/public-header";
import { getLocalizedPublicPath, getPublicLocale } from "@/lib/public-locale";
import { createPublicPageMeta } from "@/lib/public-page-meta";

// Standalone OSS homepage. It deliberately imports nothing from `pages/public/`, which is
// excluded from the OSS export.

const GITHUB_REPO_URL = "https://github.com/Berryon/berryon";

type OssLocale = "en" | "zh-CN";

interface LeadSegment {
  text: string;
  highlight?: boolean;
}

interface OssCapability {
  icon: ComponentType<{ className?: string; "aria-hidden"?: boolean }>;
  title: string;
  body: string;
}

interface OssHomeCopy {
  seoTitle: string;
  seoDescription: string;
  badge: string;
  title: string;
  lead: readonly LeadSegment[];
  openCanvas: string;
  comparePricing: string;
  starOnGithub: string;
  capabilitiesTitle: string;
  capabilities: readonly OssCapability[];
  quickstartTitle: string;
  quickstartBody: string;
  quickstartLines: readonly string[];
  quickstartCta: string;
}

const ossHomeCopy: Record<OssLocale, OssHomeCopy> = {
  en: {
    seoTitle: "Berryon — Open-Source AI Canvas, Self-Host with Docker",
    seoDescription:
      "Berryon is an AGPL-3.0 open-source alternative to Lovart + Libtv: an infinite AI canvas, a multi-turn design agent, and NodeFlow pipelines you can self-host with Docker using your own APIMart or fal.ai key.",
    badge: "AGPL-3.0 Open Source · Self-Host Ready",
    title: "Your AI design canvas, running on your own server.",
    lead: [
      { text: "The " },
      { text: "Open-Source", highlight: true },
      { text: " " },
      { text: "Alternative to Lovart + Libtv", highlight: true },
      { text: ". " },
      { text: "Bring Your Own Key — APIMart or fal.ai · $0 Platform Fee", highlight: true },
      { text: ". Your data and keys stay with you." },
    ],
    openCanvas: "Open Canvas",
    comparePricing: "Compare Pricing",
    starOnGithub: "Star on GitHub",
    capabilitiesTitle: "Everything you need to art-direct with AI",
    capabilities: [
      {
        icon: SquaresFour,
        title: "Infinite AI Canvas & Layerize",
        body: "Generate, compare models side by side, remix scenes, and split any image into editable transparent layers on one canvas.",
      },
      {
        icon: Robot,
        title: "Multi-Turn Design Agent",
        body: "Chat with an agent that sees your canvas, plans the next step, and writes results back as images you can keep editing.",
      },
      {
        icon: GitBranch,
        title: "NodeFlow Visual Pipelines",
        body: "Wire prompts, references, and models into reusable node graphs, then rerun them across a whole batch of assets.",
      },
      {
        icon: Stack,
        title: "Minimal 1-Key Docker Self-Host",
        body: "One compose file, one media key, one LLM key. Postgres, API, and web come up together with no cloud accounts required.",
      },
    ],
    quickstartTitle: "Self-host in three steps",
    quickstartBody:
      "Add one media key and one agent key, then bring the whole stack up with Docker Compose.",
    quickstartLines: [
      "cp .env.selfhost.example .env.selfhost",
      "# set APIMART_API_KEY (or FAL_KEY) + OPENAI_API_KEY (or ANTHROPIC_API_KEY)",
      "docker compose -f docker-compose.selfhost.yml --env-file .env.selfhost up -d --build",
    ],
    quickstartCta: "Read the README",
  },
  "zh-CN": {
    seoTitle: "Berryon — 开源 AI 画布，Docker 一键自托管",
    seoDescription:
      "Berryon 是 AGPL-3.0 开源的 Lovart + Libtv 替代方案：无限 AI 画布、多轮设计 Agent 与 NodeFlow 可视化流水线，用你自己的 APIMart 或 fal.ai 密钥，通过 Docker 自托管。",
    badge: "AGPL-3.0 开源 · 支持自托管",
    title: "把 AI 设计画布，跑在你自己的服务器上。",
    lead: [
      { text: "" },
      { text: "开源", highlight: true },
      { text: "的 " },
      { text: "Lovart + Libtv 替代方案", highlight: true },
      { text: "。" },
      { text: "自带密钥（BYOK）— APIMart 或 fal.ai · 平台零加价", highlight: true },
      { text: "，数据与密钥都留在你手里。" },
    ],
    openCanvas: "打开画布",
    comparePricing: "价格对比",
    starOnGithub: "在 GitHub 点 Star",
    capabilitiesTitle: "用 AI 做视觉设计所需的一切",
    capabilities: [
      {
        icon: SquaresFour,
        title: "无限 AI 画布与图层拆解",
        body: "在同一张画布上生成、多模型同屏比稿、Remix 重绘，并把任意图片拆成可编辑的透明图层。",
      },
      {
        icon: Robot,
        title: "多轮设计 Agent",
        body: "与能看懂画布的 Agent 对话，由它规划下一步，并把结果以图片写回画布，继续迭代。",
      },
      {
        icon: GitBranch,
        title: "NodeFlow 可视化流水线",
        body: "把提示词、参考图与模型连成可复用的节点图，再对整批素材一键重跑。",
      },
      {
        icon: Stack,
        title: "极简 1 Key Docker 自托管",
        body: "一个 compose 文件、一个媒体密钥、一个 LLM 密钥。Postgres、API 与 Web 一起启动，无需任何云账号。",
      },
    ],
    quickstartTitle: "三步完成自托管",
    quickstartBody: "填入一个媒体密钥和一个 Agent 密钥，再用 Docker Compose 启动整套服务。",
    quickstartLines: [
      "cp .env.selfhost.example .env.selfhost",
      "# 填写 APIMART_API_KEY（或 FAL_KEY）+ OPENAI_API_KEY（或 ANTHROPIC_API_KEY）",
      "docker compose -f docker-compose.selfhost.yml --env-file .env.selfhost up -d --build",
    ],
    quickstartCta: "阅读 README",
  },
};

// Keyword underline: draws in once on load and sweeps on hover; static when motion is reduced.
const keywordUnderlineCss = `
.oss-keyword-underline {
  background-image: linear-gradient(hsl(var(--marketing-accent)), hsl(var(--marketing-accent)));
  background-repeat: no-repeat;
  background-position: 0 100%;
  background-size: 100% 2px;
  padding-bottom: 2px;
  color: hsl(var(--foreground));
  font-weight: 600;
  -webkit-box-decoration-break: clone;
  box-decoration-break: clone;
}
@media (prefers-reduced-motion: no-preference) {
  @keyframes oss-keyword-underline-draw {
    from { background-size: 0% 2px; }
    to { background-size: 100% 2px; }
  }
  .oss-keyword-underline {
    animation: oss-keyword-underline-draw 0.9s cubic-bezier(0.22, 1, 0.36, 1) 0.25s both;
    transition: background-size 0.45s cubic-bezier(0.22, 1, 0.36, 1);
  }
  .oss-keyword-underline:hover {
    background-position: 100% 100%;
    background-size: 100% 3px;
  }
}
`;

export const handle = { indexable: true };

export const meta: MetaFunction = (args) => {
  const locale: OssLocale = getPublicLocale(args.location.pathname) === "zh-CN" ? "zh-CN" : "en";
  const copy = ossHomeCopy[locale];
  return createPublicPageMeta({
    availableLocales: ["en", "zh-CN"],
    canonicalPath: "/",
    description: copy.seoDescription,
    title: copy.seoTitle,
  })(args);
};

export default function OssHomePage() {
  const { pathname } = useLocation();
  const locale: OssLocale = getPublicLocale(pathname) === "zh-CN" ? "zh-CN" : "en";
  const copy = ossHomeCopy[locale];

  return (
    <div className="min-h-screen text-foreground">
      <style>{keywordUnderlineCss}</style>
      <PublicHeader locale={locale} />
      <main id="main-content" tabIndex={-1}>
        <section className="mx-auto w-full max-w-[56rem] px-4 pt-16 pb-14 text-center md:px-6 md:pt-24">
          <p
            className="mx-auto inline-flex items-center gap-2 rounded-full border border-marketing-accent-border bg-marketing-accent-soft px-3.5 py-1 text-xs font-medium text-marketing-accent-strong"
            data-testid="oss-home-badge"
          >
            <GithubLogo aria-hidden className="size-3.5" weight="fill" />
            {copy.badge}
          </p>
          <h1 className="mt-6 text-balance font-serif text-4xl leading-[1.1] sm:text-5xl md:text-[3.5rem]">
            {copy.title}
          </h1>
          <p
            className="mx-auto mt-5 max-w-2xl text-pretty text-base leading-8 text-muted-foreground md:text-lg"
            data-testid="oss-home-lead"
          >
            {copy.lead.map((segment) =>
              segment.highlight ? (
                <span className="oss-keyword-underline" key={segment.text}>
                  {segment.text}
                </span>
              ) : (
                segment.text
              ),
            )}
          </p>
          <div className="mt-9 flex flex-col items-center justify-center gap-3 sm:flex-row">
            <Link
              className="group inline-flex h-11 items-center gap-2 rounded-full bg-foreground px-6 text-sm font-medium text-background transition-opacity hover:opacity-90"
              data-testid="oss-home-open-canvas"
              to="/app"
            >
              {copy.openCanvas}
              <ArrowUpRight
                aria-hidden
                className="size-4 motion-safe:transition-transform motion-safe:group-hover:translate-x-0.5 motion-safe:group-hover:-translate-y-0.5"
              />
            </Link>
            <Link
              className="inline-flex h-11 items-center rounded-full border border-foreground/15 px-5 text-sm font-medium transition-colors hover:border-foreground/30 hover:bg-foreground/4"
              data-testid="oss-home-compare-pricing"
              to={getLocalizedPublicPath("/compare-pricing", locale)}
            >
              {copy.comparePricing}
            </Link>
            <a
              className="inline-flex h-11 items-center gap-2 rounded-full border border-foreground/15 px-5 text-sm font-medium transition-colors hover:border-marketing-accent hover:bg-foreground/4"
              data-testid="oss-home-github"
              href={GITHUB_REPO_URL}
              rel="noopener noreferrer"
              target="_blank"
            >
              <GithubLogo aria-hidden className="size-4" weight="fill" />
              {copy.starOnGithub}
            </a>
          </div>
        </section>

        <section
          aria-labelledby="oss-home-capabilities"
          className="mx-auto w-full max-w-6xl px-4 pb-16 md:px-6"
        >
          <h2
            className="text-balance text-center font-serif text-3xl leading-tight md:text-4xl"
            id="oss-home-capabilities"
          >
            {copy.capabilitiesTitle}
          </h2>
          <ul className="mt-10 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {copy.capabilities.map(({ icon: Icon, title, body }) => (
              <li
                className="rounded-2xl border border-foreground/10 bg-background/70 p-5"
                data-testid="oss-home-capability"
                key={title}
              >
                <span className="inline-flex size-10 items-center justify-center rounded-xl bg-marketing-accent-soft text-marketing-accent-strong">
                  <Icon aria-hidden className="size-5" />
                </span>
                <h3 className="mt-4 font-medium text-base">{title}</h3>
                <p className="mt-2 text-pretty text-sm leading-6 text-muted-foreground">{body}</p>
              </li>
            ))}
          </ul>
        </section>

        <section
          aria-labelledby="oss-home-quickstart"
          className="mx-auto w-full max-w-4xl px-4 pb-24 md:px-6"
        >
          <div className="rounded-3xl border border-foreground/10 bg-background/70 p-6 md:p-9">
            <div className="flex items-center gap-2 text-marketing-accent-strong">
              <Terminal aria-hidden className="size-5" />
              <h2
                className="font-serif text-2xl leading-tight md:text-3xl"
                id="oss-home-quickstart"
              >
                {copy.quickstartTitle}
              </h2>
            </div>
            <p className="mt-3 text-pretty text-sm leading-6 text-muted-foreground md:text-base">
              {copy.quickstartBody}
            </p>
            <pre
              className="mt-5 overflow-x-auto rounded-2xl bg-foreground p-4 text-[13px] leading-7 text-background"
              data-testid="oss-home-quickstart-code"
            >
              <code>{copy.quickstartLines.join("\n")}</code>
            </pre>
            <a
              className="mt-5 inline-flex items-center gap-1.5 text-sm font-medium text-foreground underline decoration-marketing-accent underline-offset-4"
              href={`${GITHUB_REPO_URL}#readme`}
              rel="noopener noreferrer"
              target="_blank"
            >
              {copy.quickstartCta}
              <ArrowUpRight aria-hidden className="size-3.5" />
            </a>
          </div>
        </section>
      </main>
      <PublicFooter locale={locale} />
    </div>
  );
}
