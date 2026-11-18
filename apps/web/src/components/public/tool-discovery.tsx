import { ArrowUpRight } from "@phosphor-icons/react";
import { useEffect, useRef, useState } from "react";
import { useLocation, useNavigate } from "react-router";
import { CdnImage } from "@/components/common/cdn-image";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { getLocalizedPublicPath } from "@/lib/public-locale";
import { toolDiscoveryCopy } from "../../../marketing/data/locales/tool-discovery";
import {
  TOOL_CATEGORIES,
  type ToolCategory,
  toolCategoryCopy,
} from "../../../marketing/data/tool-categories";
import {
  type DiscoveryTool,
  getDiscoveryTools,
  getHomeDiscoveryTools,
} from "../../../marketing/data/tool-discovery";
import type { MarketingLocale } from "../../../marketing/lib/i18n";
import { trackMarketingToolEvent } from "../../../marketing/lib/marketing-analytics";

type Selection = ToolCategory | "featured" | "all";

function isToolCategory(value: string | null): value is ToolCategory {
  return TOOL_CATEGORIES.some((category) => category === value);
}

function ToolCard({
  tool,
  locale,
  source,
}: {
  tool: DiscoveryTool;
  locale: MarketingLocale;
  source: "home_task_gallery" | "tool_directory";
}) {
  const copy = toolDiscoveryCopy[locale];
  return (
    <a
      className="group flex min-w-0 flex-col overflow-hidden rounded-2xl border border-border bg-card transition-colors hover:border-foreground/25 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-ring"
      data-testid="tool-discovery-card"
      href={getLocalizedPublicPath(tool.href, locale)}
      onClick={() =>
        trackMarketingToolEvent("marketing_tool_discover", {
          toolSlug: tool.href.slice(1),
          locale,
          source,
        })
      }
    >
      {tool.afterSrc ? (
        <div className="relative aspect-4/3 overflow-hidden bg-muted">
          <CdnImage
            alt=""
            aria-hidden="true"
            className="h-full w-full object-contain motion-safe:transition-transform motion-safe:group-hover:scale-[1.02]"
            decoding="async"
            height={600}
            loading="lazy"
            src={tool.afterSrc}
            width={800}
          />
          {tool.beforeSrc ? (
            <div className="absolute top-3 left-3 w-[22%] max-w-20 overflow-hidden rounded-lg border-2 border-background bg-background shadow-sm">
              <CdnImage
                alt=""
                aria-hidden="true"
                className="aspect-square w-full object-cover"
                decoding="async"
                height={100}
                loading="lazy"
                src={tool.beforeSrc}
                width={100}
              />
              <span className="block px-1 py-0.5 text-center text-[10px] text-foreground">
                {copy.before}
              </span>
            </div>
          ) : null}
        </div>
      ) : null}
      <div className={`flex flex-1 flex-col p-5 ${tool.afterSrc ? "" : "min-h-40"}`}>
        <p className="text-xs text-muted-foreground">
          {tool.kind === "local" ? copy.local : copy.ai}
        </p>
        <h3 className="mt-2 font-semibold text-lg leading-snug">{tool.label}</h3>
        <p className="mt-2 flex-1 text-sm leading-6 text-muted-foreground">{tool.body}</p>
        <span className="mt-5 inline-flex items-center gap-1 font-medium text-sm">
          {copy.action}
          <ArrowUpRight aria-hidden size={15} />
        </span>
      </div>
    </a>
  );
}

export function ToolDiscovery({
  locale,
  mode,
}: {
  locale: MarketingLocale;
  mode: "home" | "directory";
}) {
  const location = useLocation();
  const navigate = useNavigate();
  const copy = toolDiscoveryCopy[locale];
  const [homeSelection, setHomeSelection] = useState<Selection>("featured");
  const [mounted, setMounted] = useState(false);
  const pendingSelection = useRef<{ search: string; value: string } | null>(null);
  useEffect(() => setMounted(true), []);
  useEffect(() => {
    if (pendingSelection.current?.search !== location.search) pendingSelection.current = null;
  }, [location.search]);
  const queryCategory = new URLSearchParams(location.search).get("category");
  let selected: Selection = homeSelection;
  if (mode === "directory") {
    // Static prerendering only emits /tools, so the first client render must match its all-tools HTML.
    selected = "all";
    if (mounted && isToolCategory(queryCategory)) selected = queryCategory;
  }
  const category = isToolCategory(selected) ? selected : undefined;
  const tools =
    mode === "home"
      ? getHomeDiscoveryTools(locale, category)
      : getDiscoveryTools(locale).filter((tool) => !category || tool.category === category);
  let gridTitle = mode === "home" ? copy.recommended : copy.all;
  if (category) gridTitle = toolCategoryCopy[locale][category];
  const Heading = mode === "home" ? "h2" : "h1";

  function select(value: string) {
    if (mode === "home") {
      if (value === "featured" || isToolCategory(value)) setHomeSelection(value);
      return;
    }
    if (value === "all" || isToolCategory(value)) {
      if (
        value === selected ||
        (pendingSelection.current?.search === location.search &&
          pendingSelection.current.value === value)
      )
        return;
      pendingSelection.current = { search: location.search, value };
      const query = value === "all" ? "" : `?category=${value}`;
      void navigate(getLocalizedPublicPath(`/tools${query}`, locale));
    }
  }

  return (
    <section
      aria-labelledby="tool-discovery-title"
      className={
        mode === "home"
          ? "mx-auto w-full max-w-7xl px-4 py-16 sm:px-6 md:py-24 lg:px-10"
          : "mx-auto w-full max-w-7xl px-4 py-12 sm:px-6 md:py-16 lg:px-10"
      }
      data-testid={mode === "home" ? "home-tool-discovery" : "tool-directory"}
    >
      <div className="border-t border-border pt-8">
        <p className="text-xs font-medium text-muted-foreground">{copy.eyebrow}</p>
        <Heading
          className="mt-3 font-serif text-3xl leading-tight md:text-4xl"
          id="tool-discovery-title"
        >
          {mode === "home" ? copy.title : copy.directoryTitle}
        </Heading>
        <p className="mt-3 max-w-2xl text-muted-foreground leading-7">
          {mode === "home" ? copy.body : copy.directoryBody}
        </p>
      </div>
      <Tabs className="mt-8" onValueChange={select} value={selected}>
        <TabsList
          aria-label={mode === "home" ? copy.title : copy.directoryTitle}
          className="flex h-auto w-full flex-wrap justify-start gap-1 rounded-none border-b border-border bg-transparent p-0 pb-3"
        >
          <TabsTrigger
            className="rounded-full px-4 py-2"
            value={mode === "home" ? "featured" : "all"}
          >
            {mode === "home" ? copy.recommended : copy.all}
          </TabsTrigger>
          {TOOL_CATEGORIES.map((task) => (
            <TabsTrigger className="rounded-full px-4 py-2" key={task} value={task}>
              {toolCategoryCopy[locale][task]}
            </TabsTrigger>
          ))}
        </TabsList>
        <TabsContent className="mt-7" value={selected}>
          <h2 className="sr-only">{gridTitle}</h2>
          <div
            className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3"
            data-testid="tool-discovery-grid"
          >
            {tools.map((tool) => (
              <ToolCard
                key={tool.href}
                locale={locale}
                source={mode === "home" ? "home_task_gallery" : "tool_directory"}
                tool={tool}
              />
            ))}
          </div>
          {mode === "home" ? (
            <a
              className="mt-8 inline-flex items-center gap-2 rounded-full border border-border px-5 py-3 font-medium text-sm transition-colors hover:bg-muted focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
              href={getLocalizedPublicPath(
                category ? `/tools?category=${category}` : "/tools",
                locale,
              )}
            >
              {category ? copy.browseCategory[category] : copy.browseAll}
              <ArrowUpRight aria-hidden size={16} />
            </a>
          ) : null}
        </TabsContent>
      </Tabs>
    </section>
  );
}
