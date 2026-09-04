import { CdnMediaPreview } from "@/components/common/optimized-cdn-image";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { useHideShowcaseWork } from "@/hooks/use-explore";
import { adminQueryKeys } from "@/lib/admin-query-cache";
import { api } from "@/lib/api";
import { useSession } from "@/lib/auth-client";
import { buildExploreMasonryLayout, getVisibleExploreMasonryItems } from "@/lib/explore-masonry";
import { getExploreWorkRoute } from "@/lib/routes";
import { cn } from "@/lib/utils";
import { DotsThreeVertical, EyeSlashIcon, Image } from "@phosphor-icons/react";
import type { ExploreWorkSummary } from "@repo/shared";
import { useQuery } from "@tanstack/react-query";
import { motion } from "framer-motion";
import { type RefObject, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { useLocation, useNavigate } from "react-router-dom";
import { toast } from "sonner";

interface ExploreMasonryGridProps {
  works: ExploreWorkSummary[];
  loading: boolean;
  error: boolean;
  loadingLabel: string;
  errorLabel: string;
  emptyTitle: string;
  emptyDescription: string;
  className?: string;
  canLoadMore?: boolean;
  loadingMore?: boolean;
  onLoadMore?: () => void;
}

type ScrollRoot = HTMLElement | Window;

const DEFAULT_VIEWPORT = { top: 0, bottom: 1200 };
const LOAD_MORE_DISTANCE = 1200;
const EXPLORE_MASONRY_GAP = 8;

function findScrollRoot(element: HTMLElement): ScrollRoot {
  let current = element.parentElement;

  while (current) {
    const overflowY = window.getComputedStyle(current).overflowY;
    const canScroll = current.scrollHeight > current.clientHeight;
    if (canScroll && (overflowY === "auto" || overflowY === "scroll" || overflowY === "overlay")) {
      return current;
    }
    current = current.parentElement;
  }

  return window;
}

function getViewportForContainer(container: HTMLElement, root: ScrollRoot) {
  const containerRect = container.getBoundingClientRect();
  if (root === window) {
    const top = -containerRect.top;

    return {
      top,
      bottom: top + window.innerHeight,
    };
  }

  const elementRoot = root as HTMLElement;
  const rootTop = elementRoot.getBoundingClientRect().top;
  const rootHeight = elementRoot.clientHeight;
  const top = rootTop - containerRect.top;

  return {
    top,
    bottom: top + rootHeight,
  };
}

function useContainerWidth(ref: RefObject<HTMLElement | null>, active: boolean) {
  const [width, setWidth] = useState(0);

  useLayoutEffect(() => {
    if (!active) {
      setWidth(0);
      return;
    }

    const element = ref.current;
    if (!element) return;

    const updateWidth = () => setWidth(Math.floor(element.getBoundingClientRect().width));
    updateWidth();

    if (typeof ResizeObserver === "undefined") {
      window.addEventListener("resize", updateWidth);
      return () => window.removeEventListener("resize", updateWidth);
    }

    const observer = new ResizeObserver((entries) => {
      const entry = entries[0];
      if (entry) setWidth(Math.floor(entry.contentRect.width));
    });
    observer.observe(element);
    return () => observer.disconnect();
  }, [active, ref]);

  return width;
}

function ExploreMasonryCard({
  item,
  showAdminActions,
  onHide,
}: {
  item: ReturnType<typeof buildExploreMasonryLayout<ExploreWorkSummary>>["items"][number];
  showAdminActions: boolean;
  onHide: (work: ExploreWorkSummary) => void;
}) {
  const navigate = useNavigate();
  const location = useLocation();
  const { t } = useTranslation("projects");
  const { work } = item;

  const handleOpen = () => {
    navigate(getExploreWorkRoute(work.slug), {
      state: { backgroundLocation: location },
    });
  };

  return (
    <motion.article
      layout
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.22 }}
      className="absolute"
      style={{
        height: item.height,
        left: item.left,
        top: item.top,
        width: item.width,
      }}
    >
      <button
        type="button"
        onClick={handleOpen}
        aria-label={t("home.explore.openWork", { title: work.title })}
        className="group relative block h-full w-full overflow-hidden rounded-xl border border-border/80 bg-card/80 text-left transition-[border-color,background-color,transform] duration-200 hover:-translate-y-0.5 hover:border-border hover:bg-accent/50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background"
      >
        <div className="absolute inset-0 overflow-hidden bg-muted/30">
          {work.coverUrl ? (
            <CdnMediaPreview
              src={work.coverUrl}
              mediaType={null}
              imagePreset="preview"
              videoPreset="assetCard"
              alt={work.title}
              className="h-full w-full object-contain transition-transform duration-300 group-hover:scale-[1.025] group-focus-visible:scale-[1.025]"
              loading="lazy"
              decoding="async"
            />
          ) : (
            <div className="flex h-full items-center justify-center text-muted-foreground/50">
              <Image className="h-8 w-8" aria-hidden="true" />
              <span className="sr-only">{t("home.explore.noCover")}</span>
            </div>
          )}
        </div>
        <div className="pointer-events-none absolute inset-x-0 bottom-0 bg-gradient-to-t from-card via-card/85 to-transparent p-3 pt-10 opacity-0 transition-opacity duration-200 group-hover:opacity-100 group-focus-visible:opacity-100">
          <h3 className="line-clamp-1 text-sm font-medium text-foreground">{work.title}</h3>
        </div>
      </button>
      {showAdminActions ? (
        <div className="absolute right-2 top-2 z-10">
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button
                type="button"
                variant="secondary"
                size="sm"
                aria-label={t("explore.moderation.menuForWork", { title: work.title })}
                className="h-8 border border-border/80 bg-background/85 px-2 backdrop-blur-xl"
              >
                <DotsThreeVertical className="h-4 w-4" aria-hidden="true" />
                {t("explore.moderation.more")}
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end">
              <DropdownMenuItem
                onSelect={() => onHide(work)}
                className="text-destructive focus:text-destructive"
              >
                <EyeSlashIcon className="h-4 w-4" aria-hidden="true" />
                {t("explore.moderation.hide")}
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      ) : null}
    </motion.article>
  );
}

function ExploreMasonrySkeleton({ loadingLabel }: { loadingLabel: string }) {
  const heights = [240, 180, 280, 210, 320, 190, 260, 230];

  return (
    <div
      className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4"
      aria-label={loadingLabel}
    >
      {heights.map((height, index) => (
        <div
          // biome-ignore lint/suspicious/noArrayIndexKey: Static skeleton cells have no identity.
          key={index}
          className="overflow-hidden rounded-xl border border-border/70 bg-card/70"
        >
          <div className="animate-pulse bg-muted/40" style={{ height }} />
          <div className="space-y-2 p-3">
            <div className="h-4 w-3/4 animate-pulse rounded bg-muted/50" />
            <div className="h-3 w-1/2 animate-pulse rounded bg-muted/40" />
          </div>
        </div>
      ))}
    </div>
  );
}

export function ExploreMasonryGrid({
  works,
  loading,
  error,
  loadingLabel,
  errorLabel,
  emptyTitle,
  emptyDescription,
  className,
  canLoadMore = false,
  loadingMore = false,
  onLoadMore,
}: ExploreMasonryGridProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const loadMoreRef = useRef<HTMLDivElement>(null);
  const canLoadMoreRef = useRef(canLoadMore);
  const loadingMoreRef = useRef(loadingMore);
  const onLoadMoreRef = useRef(onLoadMore);
  const hasWorks = works.length > 0;
  const width = useContainerWidth(containerRef, hasWorks);
  const [viewport, setViewport] = useState(DEFAULT_VIEWPORT);
  const { data: session } = useSession();
  const userId = session?.user.id;
  const { data: adminData } = useQuery({
    queryKey: adminQueryKeys.check(userId),
    queryFn: async () => {
      const response = await api.api.admin.check.$get();
      const json = await response.json();
      return json.success ? json.data : { isAdmin: false };
    },
    enabled: Boolean(userId),
    retry: false,
  });
  const hideWork = useHideShowcaseWork();
  const { t } = useTranslation("projects");

  const layout = useMemo(
    () =>
      buildExploreMasonryLayout(works, {
        containerWidth: width,
        gap: EXPLORE_MASONRY_GAP,
      }),
    [width, works],
  );
  const visibleItems = useMemo(
    () => getVisibleExploreMasonryItems(layout.items, viewport.top, viewport.bottom),
    [layout.items, viewport.bottom, viewport.top],
  );

  const handleHide = (work: ExploreWorkSummary) => {
    hideWork.mutate(
      { workId: work.id },
      { onSuccess: () => toast.success(t("explore.moderation.hidden")) },
    );
  };

  useEffect(() => {
    canLoadMoreRef.current = canLoadMore;
    loadingMoreRef.current = loadingMore;
    onLoadMoreRef.current = onLoadMore;
  }, [canLoadMore, loadingMore, onLoadMore]);

  useEffect(() => {
    if (!hasWorks) return;

    const container = containerRef.current;
    if (!container) return;

    const root = findScrollRoot(container);
    let frame = 0;
    const updateViewport = () => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => {
        setViewport(getViewportForContainer(container, root));
      });
    };
    const scrollTarget = root === window ? window : root;

    updateViewport();
    scrollTarget.addEventListener("scroll", updateViewport, { passive: true });
    window.addEventListener("resize", updateViewport);

    return () => {
      cancelAnimationFrame(frame);
      scrollTarget.removeEventListener("scroll", updateViewport);
      window.removeEventListener("resize", updateViewport);
    };
  }, [hasWorks]);

  useEffect(() => {
    if (!hasWorks || !canLoadMore || !onLoadMore) return;

    const sentinel = loadMoreRef.current;
    if (!sentinel || typeof IntersectionObserver === "undefined") return;

    const root = findScrollRoot(sentinel);
    const observerRoot: Element | null = root instanceof HTMLElement ? root : null;
    const observer = new IntersectionObserver(
      (entries) => {
        if (!entries.some((entry) => entry.isIntersecting)) return;
        if (!canLoadMoreRef.current || loadingMoreRef.current) return;
        onLoadMoreRef.current?.();
      },
      {
        root: observerRoot,
        rootMargin: `${LOAD_MORE_DISTANCE}px 0px`,
      },
    );

    observer.observe(sentinel);
    return () => observer.disconnect();
  }, [canLoadMore, hasWorks, onLoadMore]);

  useEffect(() => {
    if (!canLoadMore || loadingMore || !onLoadMore || layout.totalHeight <= 0) return;
    if (viewport.bottom >= layout.totalHeight - LOAD_MORE_DISTANCE) {
      onLoadMore();
    }
  }, [canLoadMore, layout.totalHeight, loadingMore, onLoadMore, viewport.bottom]);

  if (loading && works.length === 0) {
    return <ExploreMasonrySkeleton loadingLabel={loadingLabel} />;
  }

  if (error && works.length === 0) {
    return (
      <div className="rounded-xl border border-border/70 bg-card/70 px-4 py-8 text-center text-sm text-muted-foreground">
        {errorLabel}
      </div>
    );
  }

  if (works.length === 0) {
    return (
      <div className="rounded-xl border border-border/70 bg-card/70 px-4 py-10 text-center">
        <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-xl border border-border/70 bg-secondary/40 text-muted-foreground">
          <Image className="h-6 w-6" aria-hidden="true" />
        </div>
        <h3 className="mt-4 text-sm font-medium text-foreground">{emptyTitle}</h3>
        <p className="mt-1 text-sm text-muted-foreground">{emptyDescription}</p>
      </div>
    );
  }

  return (
    <div
      className={cn("space-y-4", className)}
      data-explore-can-load-more={canLoadMore ? "true" : "false"}
      data-explore-loaded-count={works.length}
      data-explore-loading-more={loadingMore ? "true" : "false"}
    >
      <div
        ref={containerRef}
        className="relative w-full"
        style={{ height: Math.max(layout.totalHeight, 1) }}
      >
        {width > 0
          ? visibleItems.map((item) => (
              <ExploreMasonryCard
                key={item.work.id}
                item={item}
                showAdminActions={adminData?.isAdmin === true && item.work.category === "showcase"}
                onHide={handleHide}
              />
            ))
          : null}
      </div>
      <div ref={loadMoreRef} aria-hidden="true" className="h-px w-full" />
      {loadingMore ? (
        <div className="py-4 text-center text-sm text-muted-foreground">
          {t("explore.page.loadingMore")}
        </div>
      ) : null}
    </div>
  );
}
