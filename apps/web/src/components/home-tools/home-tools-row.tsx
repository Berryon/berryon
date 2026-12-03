import { CaretLeft, CaretRight, ClockCounterClockwise } from "@phosphor-icons/react";
import { lazy, Suspense, useCallback, useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { CdnImage } from "@/components/common/cdn-image";
import { useSession } from "@/lib/auth-client";
import { cn } from "@/lib/utils";
import { HOME_TOOL_CATALOG, type HomeToolCardVisual, type HomeToolSlug } from "./home-tool-catalog";

const ToolDialog = lazy(() => import("./tool-dialog"));

export function HomeToolsRow() {
  const { data: session } = useSession();
  return session?.user.id ? <SignedInTools key={session.user.id} owner={session.user.id} /> : null;
}

function ToolCardVisual({ visual }: { visual: HomeToolCardVisual }) {
  if (visual.kind === "split") {
    return (
      <span
        aria-hidden={true}
        className="relative h-[54px] w-[54px] shrink-0 overflow-hidden rounded-lg border border-border/60 bg-muted"
      >
        <span
          className={cn("absolute inset-0", visual.cutout && "cutout-checkerboard-dark")}
          style={{ clipPath: "inset(0 0 0 50%)" }}
        >
          <CdnImage
            src={visual.afterSrc}
            alt=""
            loading="eager"
            decoding="async"
            className="h-full w-full object-cover"
          />
        </span>
        <span className="absolute inset-0" style={{ clipPath: "inset(0 50% 0 0)" }}>
          <CdnImage
            src={visual.beforeSrc}
            alt=""
            loading="eager"
            decoding="async"
            className="h-full w-full object-cover"
          />
        </span>
        <span className="pointer-events-none absolute inset-y-0 left-1/2 w-px -translate-x-1/2 bg-foreground/85" />
      </span>
    );
  }

  return (
    <span
      aria-hidden={true}
      className="relative h-[54px] w-[54px] shrink-0 overflow-hidden rounded-lg border border-border/60 bg-muted"
    >
      <CdnImage
        src={visual.src}
        alt=""
        loading="eager"
        decoding="async"
        className="h-full w-full object-cover"
      />
      <span className="pointer-events-none absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/80 via-black/45 to-transparent px-1 pb-1 pt-2.5 text-center font-mono text-[9px] font-semibold leading-none tracking-tight text-white">
        {visual.badge}
      </span>
    </span>
  );
}

function SignedInTools({ owner }: { owner: string }) {
  const { t } = useTranslation("app", { keyPrefix: "homeTools" });
  const [view, setView] = useState<HomeToolSlug | "history" | null>(null);
  const [initialized, setInitialized] = useState(false);
  const trigger = useRef<HTMLButtonElement>(null);
  const scrollerRef = useRef<HTMLDivElement>(null);
  const [scrollState, setScrollState] = useState({ canPrev: false, canNext: true });

  const syncScrollState = useCallback(() => {
    const node = scrollerRef.current;
    if (!node) return;
    const maxScroll = Math.max(0, node.scrollWidth - node.clientWidth);
    setScrollState({
      canPrev: node.scrollLeft > 4,
      canNext: node.scrollLeft < maxScroll - 4,
    });
  }, []);

  useEffect(() => {
    const node = scrollerRef.current;
    if (!node) return;
    syncScrollState();
    const observer = new ResizeObserver(syncScrollState);
    observer.observe(node);
    return () => observer.disconnect();
  }, [syncScrollState]);

  function scrollStrip(direction: -1 | 1) {
    const node = scrollerRef.current;
    if (!node) return;
    const delta = Math.max(260, Math.round(node.clientWidth * 0.72));
    node.scrollBy({ left: direction * delta, behavior: "smooth" });
  }

  function open(button: HTMLButtonElement, target: HomeToolSlug | "history") {
    trigger.current = button;
    setInitialized(true);
    setView(target);
  }

  return (
    <section aria-label={t("title")} data-home-tools-section>
      <div className="mb-3 flex flex-wrap items-center gap-x-2.5 gap-y-1.5">
        <div className="flex min-w-0 flex-wrap items-baseline gap-x-2.5 gap-y-0.5">
          <h2 className="text-sm font-semibold tracking-tight text-foreground">{t("title")}</h2>
          <p className="text-xs text-muted-foreground">{t("subtitle")}</p>
        </div>
        <div className="ml-auto flex items-center gap-1.5">
          <button
            type="button"
            onClick={(event) => open(event.currentTarget, "history")}
            className="inline-flex h-7 items-center gap-1.5 rounded-full border border-border/70 bg-card/60 px-2.5 text-xs font-medium text-muted-foreground transition-colors hover:border-border hover:bg-accent/50 hover:text-foreground focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-ring"
          >
            <ClockCounterClockwise size={13} aria-hidden={true} />
            <span>{t("history")}</span>
          </button>
          <div className="hidden items-center gap-1 sm:flex">
            <button
              type="button"
              aria-label={t("scrollPrev")}
              disabled={!scrollState.canPrev}
              onClick={() => scrollStrip(-1)}
              className="inline-flex h-7 w-7 items-center justify-center rounded-full border border-border/70 bg-card/70 text-foreground transition-colors hover:border-border hover:bg-accent/60 focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-ring disabled:cursor-default disabled:opacity-35"
            >
              <CaretLeft size={13} weight="bold" aria-hidden={true} />
            </button>
            <button
              type="button"
              aria-label={t("scrollNext")}
              disabled={!scrollState.canNext}
              onClick={() => scrollStrip(1)}
              className="inline-flex h-7 w-7 items-center justify-center rounded-full border border-border/70 bg-card/70 text-foreground transition-colors hover:border-border hover:bg-accent/60 focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-ring disabled:cursor-default disabled:opacity-35"
            >
              <CaretRight size={13} weight="bold" aria-hidden={true} />
            </button>
          </div>
        </div>
      </div>

      <div className="relative">
        <div
          ref={scrollerRef}
          onScroll={syncScrollState}
          data-home-tools-carousel
          className="flex snap-x snap-mandatory gap-2.5 overflow-x-auto pb-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
        >
          {HOME_TOOL_CATALOG.map((tool) => {
            const isAi = tool.kind === "ai";
            return (
              <button
                key={tool.slug}
                type="button"
                data-home-tool-card={tool.slug}
                onClick={(event) => open(event.currentTarget, tool.slug)}
                className="group flex min-h-[74px] w-[232px] shrink-0 snap-start items-center gap-3 rounded-xl border border-border/70 bg-card px-2.5 py-2 text-left transition-colors hover:border-foreground/25 hover:bg-accent/45 focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-ring sm:w-[244px]"
              >
                <ToolCardVisual visual={tool.cardVisual} />
                <span className="min-w-0 flex-1">
                  <span className="flex items-center gap-1.5">
                    <span className="truncate text-[13px] font-semibold leading-tight text-foreground">
                      {t(tool.slug)}
                    </span>
                    <span
                      className={cn(
                        "shrink-0 rounded-full px-1.5 py-0.5 text-[10px] font-semibold leading-none",
                        isAi
                          ? "bg-primary/12 text-primary"
                          : "bg-emerald-500/12 text-emerald-600 dark:text-emerald-400",
                      )}
                    >
                      {isAi ? t("badges.ai") : t("badges.local")}
                    </span>
                  </span>
                  <span className="mt-1.5 block truncate text-[11.5px] leading-snug text-muted-foreground">
                    {t(`descriptions.${tool.slug}`)}
                  </span>
                </span>
              </button>
            );
          })}
        </div>

        {scrollState.canPrev && (
          <div
            aria-hidden={true}
            className="pointer-events-none absolute inset-y-0 left-0 w-8 bg-gradient-to-r from-background to-transparent"
          />
        )}
        {scrollState.canNext && (
          <div
            aria-hidden={true}
            className="pointer-events-none absolute inset-y-0 right-0 w-10 bg-gradient-to-l from-background to-transparent"
          />
        )}
      </div>

      {initialized && (
        <Suspense fallback={null}>
          <ToolDialog
            owner={owner}
            view={view}
            setView={setView}
            restoreFocus={() => trigger.current?.focus()}
          />
        </Suspense>
      )}
    </section>
  );
}
