import {
  ArrowUpRight,
  CaretLeft,
  CaretRight,
  Check,
  Copy,
  DownloadSimple,
  Play,
  WarningCircle,
  X,
} from "@phosphor-icons/react";
import type { MarketingToolHistory as HistoryInput } from "@repo/shared";
import { useInfiniteQuery } from "@tanstack/react-query";
import { useEffect, useEffectEvent, useRef, useState } from "react";
import { Link } from "react-router";
import { BerryonLoader } from "@/components/common/berryon-loader";
import { CdnImage } from "@/components/common/cdn-image";
import { GenerationsPageLink } from "@/components/common/generations-page-link";
import { backgroundChangerLabel } from "@/components/home-tools/locales/copy";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogTitle,
} from "@/components/ui/dialog";
import { useSession } from "@/lib/auth-client";
import { downloadFile } from "@/lib/download-utils";
import { type GenerationsPage, generationsPage } from "@/lib/generations-page";
import { cancelMarketingToolTask, getMarketingToolHistoryPage } from "@/lib/marketing-tool-client";
import { queryClient } from "@/lib/query-client";
import { accountCopy } from "../../data/locales/account";
import { componentCopy } from "../../data/locales/components";
import { getFooterNavigation } from "../../data/navigation";
import { getLocalizedPath, type MarketingLocale } from "../../lib/i18n";
import { formatHistoryCharge, isHistoryQueueDelayed } from "../../lib/marketing-history";
import { marketingTaskErrorMessage } from "../../lib/marketing-task-error";
import {
  ACTIVE_TASK_STATUSES,
  getTaskMarketingToolMetadata,
  type MarketingToolTaskSummary,
} from "../../lib/marketing-tools-api";
import { MarketingAuthModal } from "./MarketingAuthModal";
import {
  isUnauthorizedMarketingRead,
  marketingHistoryReadOptions,
} from "./useMarketingTaskPolling";

type Props = {
  isSignedIn: boolean;
  locale: MarketingLocale;
  selectedTaskId?: string;
  selectedTaskStatus?: string;
  toolSlug?: string;
  fullPage?: GenerationsPage | null;
};

const checkerboard = {
  backgroundImage:
    "conic-gradient(var(--color-muted) 25%, transparent 0 50%, var(--color-muted) 0 75%, transparent 0)",
  backgroundSize: "16px 16px",
};

function ResultImage({ url, label, failed }: { url: string; label: string; failed: string }) {
  const [hasError, setHasError] = useState(false);
  if (hasError)
    return <span className="p-3 text-center text-xs text-muted-foreground">{failed}</span>;
  return (
    <CdnImage
      src={url}
      alt={label}
      className="h-full w-full object-contain"
      onError={() => setHasError(true)}
    />
  );
}

export function MarketingToolHistory({
  isSignedIn,
  locale,
  selectedTaskId,
  selectedTaskStatus,
  toolSlug,
  fullPage = generationsPage,
}: Props) {
  const copy = accountCopy[locale];
  const runnerCopy = componentCopy[locale].marketingToolRunner;
  const { data: session, isPending, refetch: refetchSession } = useSession();
  const [loginOpen, setLoginOpen] = useState(false);
  const [selection, setSelection] = useState<{ taskId: string; index: number } | null>(null);
  const thumbnailRef = useRef<HTMLButtonElement | null>(null);
  const [downloading, setDownloading] = useState(false);
  const [downloadError, setDownloadError] = useState(false);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [copyError, setCopyError] = useState<string | null>(null);
  const [cancellingId, setCancellingId] = useState<string | null>(null);
  const [cancelErrorId, setCancelErrorId] = useState<string | null>(null);
  const history = useInfiniteQuery(
    {
      queryKey: ["marketing-history", session?.user.id, toolSlug],
      queryFn: ({ pageParam }) =>
        getMarketingToolHistoryPage({ toolSlug, limit: 6, cursor: pageParam }),
      initialPageParam: null as HistoryInput["cursor"],
      getNextPageParam: (lastPage) => lastPage.nextCursor ?? undefined,
      ...marketingHistoryReadOptions(isSignedIn && Boolean(session?.user.id)),
      refetchOnWindowFocus: true,
      refetchOnMount: "always",
      refetchInterval: (query) =>
        query.state.data?.pages.some((page) =>
          page.tasks.some(
            (task) =>
              task.status === "awaiting_submission" || ACTIVE_TASK_STATUSES.has(task.status),
          ),
        )
          ? 5000
          : false,
    },
    queryClient,
  );

  const unauthorized = isUnauthorizedMarketingRead(history.error);
  const refreshSession = useEffectEvent(() => void refetchSession());
  useEffect(() => {
    if (unauthorized) refreshSession();
  }, [unauthorized]);

  useEffect(() => {
    if (!selectedTaskId || !selectedTaskStatus) return;
    void queryClient.invalidateQueries({ queryKey: ["marketing-history"] });
    void queryClient.invalidateQueries({ queryKey: ["user", "me"] });
  }, [selectedTaskId, selectedTaskStatus]);

  useEffect(() => {
    if (!copiedId) return;
    const timer = window.setTimeout(() => setCopiedId(null), 2000);
    return () => window.clearTimeout(timer);
  }, [copiedId]);

  const tasks =
    isSignedIn && !unauthorized ? (history.data?.pages.flatMap((page) => page.tasks) ?? []) : [];
  const checkedAt = history.dataUpdatedAt || Date.now();
  const preview = tasks.find((task) => task.id === selection?.taskId);
  const result = selection ? preview?.results?.[selection.index] : undefined;
  const links = getFooterNavigation(locale).flatMap<{ href: string; label: string }>(
    (group) => group.links,
  );
  function toolLink(task: MarketingToolTaskSummary) {
    const slug = getTaskMarketingToolMetadata(task)?.toolSlug;
    if (slug === "ai-background-changer")
      return { label: backgroundChangerLabel[locale], href: null };
    const toolPath = slug === "seedream-5-pro-layerize" ? "image-layer-separator" : slug;
    return toolPath ? links.find((link) => link.href === `/${toolPath}`) : undefined;
  }
  const origin = preview ? toolLink(preview) : undefined;
  const dateFormatter = new Intl.DateTimeFormat(locale, {
    dateStyle: "medium",
    timeStyle: "short",
  });
  const loading = isPending || (isSignedIn && history.isPending);

  async function copyId(id: string) {
    setCopyError(null);
    try {
      await navigator.clipboard.writeText(id);
      setCopiedId(id);
    } catch {
      setCopyError(id);
    }
  }

  async function cancelTask(id: string) {
    if (cancellingId) return;
    setCancellingId(id);
    setCancelErrorId(null);
    try {
      await cancelMarketingToolTask(id);
    } catch {
      setCancelErrorId(id);
    } finally {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ["marketing-history"] }),
        queryClient.invalidateQueries({ queryKey: ["user", "me"] }),
      ]);
      setCancellingId(null);
    }
  }

  function movePreview(delta: number) {
    if (!selection || !preview?.results) return;
    const index = selection.index + delta;
    if (index < 0 || index >= preview.results.length) return;
    setSelection({ ...selection, index });
    setDownloadError(false);
  }

  async function download() {
    if (!result) return;
    setDownloading(true);
    setDownloadError(false);
    try {
      const extension = new URL(result.url, window.location.origin).pathname.split(".").at(-1);
      const suffix =
        extension && /^(png|jpe?g|webp|avif|mp4|webm)$/i.test(extension) ? extension : "png";
      const saved = await downloadFile(result.url, `berryon-${result.mediaId}.${suffix}`);
      setDownloadError(!saved.success);
    } catch {
      setDownloadError(true);
    } finally {
      setDownloading(false);
    }
  }

  return (
    <section
      id={toolSlug ? "my-generations" : undefined}
      aria-label={copy.history}
      className={
        toolSlug
          ? "mx-auto my-8 w-full max-w-6xl scroll-mt-32 border-t border-border px-4 pt-6 sm:px-0"
          : "w-full"
      }
      data-testid="marketing-tool-history"
    >
      {toolSlug ? (
        <>
          <h2 className="text-lg font-medium">{copy.history}</h2>
          <p className="mt-1 text-sm text-muted-foreground">{copy.historyScope}</p>
        </>
      ) : null}
      {history.isError && isSignedIn ? (
        <div role="alert" className="mt-4 flex items-center gap-3 text-sm text-destructive">
          {runnerCopy.history.loadFailed}
          <Button
            variant="outline"
            size="sm"
            disabled={history.isFetching}
            onClick={() => void history.refetch()}
          >
            {copy.retry}
          </Button>
        </div>
      ) : null}
      {!tasks.length && !(isSignedIn && history.isError) ? (
        <div className="mt-4 rounded-xl border border-dashed border-border p-6 text-center">
          {loading ? (
            <BerryonLoader size="region" label={copy.historyLoading} />
          ) : (
            <output className="block text-sm text-muted-foreground">
              {isSignedIn ? copy.historyEmpty : copy.historyLogin}
            </output>
          )}
          {!isSignedIn && !isPending ? (
            <Button
              variant="outline"
              className="mt-4 rounded-full"
              onClick={() => setLoginOpen(true)}
            >
              {copy.signIn}
            </Button>
          ) : null}
        </div>
      ) : null}
      <div className="mt-2 divide-y divide-border">
        {tasks.map((task) => {
          const link = toolLink(task);
          const status = task.status === "awaiting_submission" ? "queued" : task.status;
          const active = ACTIVE_TASK_STATUSES.has(status);
          const results = task.results ?? [];
          return (
            <article key={task.id} className="min-w-0 py-5" data-task-id={task.id}>
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  {link?.href ? (
                    <Link
                      to={getLocalizedPath(link.href, locale)}
                      className="inline-flex min-h-9 items-center gap-1.5 text-sm font-semibold underline-offset-4 hover:underline focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-ring"
                    >
                      {link.label}
                      <ArrowUpRight aria-hidden className="size-3.5 shrink-0" />
                    </Link>
                  ) : (
                    <p className="py-2 text-sm font-medium text-muted-foreground">
                      {link?.label ?? copy.unknownTool}
                    </p>
                  )}
                  <p className="mt-0.5 text-xs leading-relaxed text-muted-foreground">
                    <time dateTime={task.createdAt}>
                      {dateFormatter.format(new Date(task.createdAt))}
                    </time>
                    {results.length
                      ? ` · ${copy.results.replace("{count}", String(results.length))}`
                      : ""}
                  </p>
                  <p className="mt-1 text-xs text-muted-foreground">
                    {formatHistoryCharge(task, locale)}
                  </p>
                </div>
                <span className="mt-1 inline-flex shrink-0 items-center gap-1.5 rounded-full bg-muted px-2.5 py-1 text-xs">
                  {active ? (
                    <BerryonLoader size="inline" label={runnerCopy.status[status]} />
                  ) : null}
                  {task.status === "succeeded" ? <Check aria-hidden className="size-3" /> : null}
                  <span aria-hidden={active}>{runnerCopy.status[status]}</span>
                </span>
              </div>
              {isHistoryQueueDelayed(task, checkedAt) ? (
                <div className="mt-3 flex flex-wrap items-center gap-3 rounded-lg border border-border p-3">
                  <p className="min-w-40 flex-1 text-sm text-muted-foreground">
                    {copy.queueDelayed}
                  </p>
                  <Button
                    variant="outline"
                    className="h-11"
                    aria-busy={cancellingId === task.id}
                    disabled={Boolean(cancellingId)}
                    onClick={() => void cancelTask(task.id)}
                  >
                    <span aria-hidden="true" className="inline-flex size-4">
                      {cancellingId === task.id ? (
                        <BerryonLoader size="inline" label={copy.cancelTask} />
                      ) : null}
                    </span>
                    {copy.cancelTask}
                  </Button>
                </div>
              ) : null}
              {cancelErrorId === task.id ? (
                <p role="alert" className="mt-2 text-sm text-destructive">
                  {copy.cancelFailed}
                </p>
              ) : null}
              {results.length ? (
                <div className="mt-3 grid grid-cols-2 gap-2.5 sm:grid-cols-[repeat(auto-fill,minmax(120px,150px))]">
                  {results.map((item, index) => (
                    <button
                      key={item.mediaId}
                      type="button"
                      aria-label={`${copy.preview} · ${link?.label ?? copy.unknownTool} · ${index + 1} / ${results.length}`}
                      className="relative flex aspect-square min-w-0 items-center justify-center overflow-hidden rounded-lg border border-border bg-background transition-colors hover:border-foreground/40 focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-ring"
                      style={checkerboard}
                      onClick={(event) => {
                        thumbnailRef.current = event.currentTarget;
                        setSelection({ taskId: task.id, index });
                        setDownloadError(false);
                      }}
                    >
                      {item.mediaType === "image" ? (
                        <ResultImage
                          key={item.url}
                          url={item.url}
                          label=""
                          failed={copy.imageFailed}
                        />
                      ) : (
                        <Play aria-hidden className="size-7" />
                      )}
                      {results.length > 1 ? (
                        <span className="absolute right-1.5 bottom-1.5 rounded bg-background/90 px-1.5 py-0.5 text-[10px] tabular-nums text-muted-foreground">
                          {index + 1}
                        </span>
                      ) : null}
                    </button>
                  ))}
                </div>
              ) : (
                <p className="mt-3 flex items-center gap-2 rounded-lg bg-muted/50 p-4 text-sm text-muted-foreground">
                  {!active ? <WarningCircle aria-hidden className="size-4 shrink-0" /> : null}
                  {active ? runnerCopy.generating : copy.noResults}
                </p>
              )}
              {task.status === "failed" ? (
                <p className="mt-2 line-clamp-3 break-words text-sm text-destructive">
                  {marketingTaskErrorMessage(task, {
                    failed: runnerCopy.errors.generationFailed,
                    contentPolicy: runnerCopy.errors.generationContentPolicy,
                  })}
                </p>
              ) : null}
              <div className="mt-1 flex min-h-11 flex-wrap items-center gap-2 text-xs text-muted-foreground">
                <span className="font-mono" title={task.id}>
                  Task ID · {task.id.slice(0, 8)}…{task.id.slice(-4)}
                </span>
                <Button
                  variant="ghost"
                  className="size-11 p-0"
                  aria-label={copy.copyTaskId}
                  title={copy.copyTaskId}
                  onClick={() => void copyId(task.id)}
                >
                  {copiedId === task.id ? (
                    <Check aria-hidden className="size-3.5" />
                  ) : (
                    <Copy aria-hidden className="size-3.5" />
                  )}
                </Button>
                <output>{copiedId === task.id ? copy.copied : ""}</output>
                {copyError === task.id ? (
                  <span role="alert" className="text-destructive">
                    {copy.copyFailed}
                  </span>
                ) : null}
              </div>
            </article>
          );
        })}
      </div>
      {toolSlug && fullPage && tasks.length > 0 ? (
        <GenerationsPageLink page={fullPage} locale={locale} className="mt-5 rounded-full" />
      ) : history.hasNextPage && isSignedIn ? (
        <Button
          variant="outline"
          className="mt-5 rounded-full"
          disabled={history.isFetching}
          onClick={() => void history.fetchNextPage()}
        >
          {copy.more}
        </Button>
      ) : null}
      <Dialog
        open={Boolean(result)}
        onOpenChange={(open) => {
          if (!open) setSelection(null);
        }}
      >
        <DialogContent
          hideCloseButton
          className="flex h-dvh max-h-dvh w-full max-w-none flex-col gap-0 overflow-hidden p-0 sm:h-[88dvh] sm:max-w-5xl sm:rounded-2xl"
          style={{ zIndex: 70 }}
          onCloseAutoFocus={(event) => {
            event.preventDefault();
            thumbnailRef.current?.focus({ preventScroll: true });
          }}
          onKeyDown={(event) => {
            if (event.target instanceof HTMLVideoElement) return;
            if (event.key === "ArrowLeft") {
              event.preventDefault();
              movePreview(-1);
            }
            if (event.key === "ArrowRight") {
              event.preventDefault();
              movePreview(1);
            }
          }}
        >
          <div className="flex shrink-0 items-center justify-between gap-3 border-b border-border px-4 py-3 sm:px-6">
            <div className="min-w-0">
              <DialogTitle className="text-base leading-snug">
                {origin?.label ?? copy.preview}
              </DialogTitle>
              <DialogDescription className="mt-1 text-xs">
                {preview ? dateFormatter.format(new Date(preview.createdAt)) : copy.history}
              </DialogDescription>
            </div>
            <DialogClose asChild>
              <Button variant="ghost" className="size-11 shrink-0 p-0" aria-label={copy.close}>
                <X aria-hidden className="size-5" />
              </Button>
            </DialogClose>
          </div>
          <div
            className="flex min-h-0 flex-1 items-center justify-center overflow-hidden bg-background p-3 sm:p-5"
            style={checkerboard}
          >
            {result?.mediaType === "image" ? (
              <ResultImage
                key={result.url}
                url={result.url}
                label={copy.preview}
                failed={copy.imageFailed}
              />
            ) : null}
            {result && result.mediaType !== "image" ? (
              <video
                key={result.mediaId}
                src={result.url}
                controls
                className="h-full w-full object-contain"
              >
                <track kind="captions" />
              </video>
            ) : null}
          </div>
          <div className="shrink-0 border-t border-border px-4 pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] sm:px-6">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-1">
                <Button
                  variant="ghost"
                  className="size-11 p-0"
                  disabled={!selection || selection.index === 0}
                  aria-label={copy.previous}
                  onClick={() => movePreview(-1)}
                >
                  <CaretLeft aria-hidden className="size-5" />
                </Button>
                <span aria-live="polite" className="min-w-12 text-center text-sm tabular-nums">
                  {selection ? selection.index + 1 : 0} / {preview?.results?.length ?? 0}
                </span>
                <Button
                  variant="ghost"
                  className="size-11 p-0"
                  disabled={!selection || selection.index >= (preview?.results?.length ?? 0) - 1}
                  aria-label={copy.next}
                  onClick={() => movePreview(1)}
                >
                  <CaretRight aria-hidden className="size-5" />
                </Button>
              </div>
              <Button
                className="h-11 rounded-full px-5"
                aria-label={copy.download}
                aria-busy={downloading}
                disabled={downloading || !result}
                onClick={() => void download()}
              >
                {downloading ? (
                  <BerryonLoader size="inline" label={copy.download} />
                ) : (
                  <DownloadSimple aria-hidden className="size-4" />
                )}
                {copy.download}
              </Button>
            </div>
            {downloadError ? (
              <p role="alert" className="mt-2 text-sm text-destructive">
                {copy.downloadFailed}
              </p>
            ) : null}
          </div>
        </DialogContent>
      </Dialog>
      {loginOpen ? (
        <MarketingAuthModal
          copy={runnerCopy.auth}
          open={loginOpen}
          onOpenChange={setLoginOpen}
          onAuthenticated={async () => {
            await refetchSession();
            setLoginOpen(false);
          }}
        />
      ) : null}
    </section>
  );
}
