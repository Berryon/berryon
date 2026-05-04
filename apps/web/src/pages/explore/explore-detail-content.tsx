import { CdnImage } from "@/components/common/cdn-image";
import { CdnMediaPreview } from "@/components/common/optimized-cdn-image";
import { Button } from "@/components/ui/button";
import {
  useExploreWorkDetail,
  useRemixExploreAsset,
  useSaveExploreWork,
} from "@/hooks/use-explore";
import { cn } from "@/lib/utils";
import {
  ArrowLeftIcon,
  ArrowRightIcon,
  BookmarkSimpleIcon,
  CaretLeftIcon,
  CaretRightIcon,
  ImageIcon,
  SparkleIcon,
  SpinnerGapIcon,
  XIcon,
} from "@phosphor-icons/react";
import type { ExploreAssetDetail } from "@repo/shared";
import { type ReactNode, useEffect, useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import { useNavigate } from "react-router-dom";
import { toast } from "sonner";
import { AuthGatedAction } from "./auth-gated-action";
import { buildExploreDetailParams, getExploreRequestParamRows } from "./explore-detail-helpers";

interface ExploreDetailContentProps {
  slugOrId: string;
  initialAssetId?: string;
  presentation: "modal" | "page";
  onClose?: () => void;
}

function getAspectRatio(asset: ExploreAssetDetail): string {
  const divisor = gcd(asset.width, asset.height);
  return `${asset.width / divisor}:${asset.height / divisor}`;
}

function gcd(a: number, b: number): number {
  return b === 0 ? a : gcd(b, a % b);
}

function MediaStage({ asset, title }: { asset: ExploreAssetDetail; title: string }) {
  if (asset.mediaType === "video") {
    return (
      // biome-ignore lint/a11y/useMediaCaption: community AI videos do not include caption tracks.
      <video
        key={asset.url}
        src={asset.url}
        controls
        crossOrigin="anonymous"
        className="max-h-full max-w-full rounded-xl object-contain"
      />
    );
  }

  return (
    <CdnImage
      key={asset.url}
      src={asset.url}
      alt={title}
      className="max-h-full max-w-full rounded-xl object-contain"
    />
  );
}

function DetailRow({ label, value }: { label: string; value: ReactNode }) {
  return (
    <div className="grid grid-cols-[112px_minmax(0,1fr)] gap-3 text-xs">
      <dt className="text-muted-foreground">{label}</dt>
      <dd className="min-w-0 break-words font-mono text-foreground">{value}</dd>
    </div>
  );
}

function LoadingState() {
  const { t } = useTranslation("projects");
  return (
    <div className="flex min-h-[420px] items-center justify-center text-muted-foreground">
      <SpinnerGapIcon className="mr-2 h-4 w-4 animate-spin" aria-hidden="true" />
      <span className="text-sm">{t("explore.detail.loading")}</span>
    </div>
  );
}

export function ExploreDetailContent({
  slugOrId,
  initialAssetId,
  presentation,
  onClose,
}: ExploreDetailContentProps) {
  const { t } = useTranslation("projects");
  const navigate = useNavigate();
  const [selectedAssetId, setSelectedAssetId] = useState(initialAssetId);
  const detailParams = useMemo(
    () => buildExploreDetailParams(slugOrId, initialAssetId),
    [slugOrId, initialAssetId],
  );
  const { data, isPending, isError } = useExploreWorkDetail(detailParams);
  const saveMutation = useSaveExploreWork();
  const remixMutation = useRemixExploreAsset();
  const [isRemixReady, setIsRemixReady] = useState(false);
  const work = data?.work;
  const assets = work?.assets ?? [];
  const selectedAsset = assets.find((asset) => asset.id === selectedAssetId) ?? assets[0] ?? null;
  const selectedIndex = selectedAsset
    ? Math.max(
        0,
        assets.findIndex((asset) => asset.id === selectedAsset.id),
      )
    : -1;
  const hasMultipleAssets = assets.length > 1;
  const detailRows = selectedAsset ? getExploreRequestParamRows(selectedAsset.requestPayload) : [];
  const authorName = work?.author.name?.trim() || t("home.explore.unknownAuthor");
  const isModal = presentation === "modal";

  useEffect(() => {
    setSelectedAssetId(initialAssetId);
  }, [initialAssetId]);

  useEffect(() => {
    if (!selectedAssetId && assets[0]) {
      setSelectedAssetId(assets[0].id);
      return;
    }

    if (
      selectedAssetId &&
      assets.length > 0 &&
      !assets.some((asset) => asset.id === selectedAssetId)
    ) {
      setSelectedAssetId(assets[0].id);
    }
  }, [assets, selectedAssetId]);

  const selectAssetAt = (nextIndex: number) => {
    const nextAsset = assets[nextIndex];
    if (nextAsset) setSelectedAssetId(nextAsset.id);
  };

  const handlePrevious = () => {
    if (!hasMultipleAssets) return;
    selectAssetAt((selectedIndex - 1 + assets.length) % assets.length);
  };

  const handleNext = () => {
    if (!hasMultipleAssets) return;
    selectAssetAt((selectedIndex + 1) % assets.length);
  };

  const handleSave = async () => {
    if (!work || !selectedAsset) return;
    await saveMutation.mutateAsync({ workId: work.id, assetId: selectedAsset.id });
    toast.success(t("explore.detail.toast.saved"));
  };

  const handleRemix = async () => {
    if (!selectedAsset) return;
    await remixMutation.mutateAsync({ assetId: selectedAsset.id });
    setIsRemixReady(true);
    toast.success(t("explore.detail.toast.remixReady"));
  };

  if (isPending) {
    return <LoadingState />;
  }

  if (isError || !work) {
    return (
      <div className="flex min-h-[420px] flex-col items-center justify-center gap-3 px-6 text-center">
        <p className="text-sm font-medium text-foreground">{t("explore.detail.errorTitle")}</p>
        <p className="max-w-sm text-sm text-muted-foreground">
          {t("explore.detail.errorDescription")}
        </p>
        <Button variant="outline" size="sm" onClick={() => navigate(-1)}>
          <ArrowLeftIcon className="h-4 w-4" aria-hidden="true" />
          {t("explore.detail.actions.back")}
        </Button>
      </div>
    );
  }

  const Root = isModal ? "section" : "main";

  return (
    <Root
      aria-label={isModal ? t("explore.detail.a11yTitle") : undefined}
      className={cn(
        "min-h-0 bg-background text-foreground",
        isModal ? "max-h-[inherit] overflow-y-auto" : "min-h-screen",
      )}
    >
      <div className={cn("mx-auto w-full", isModal ? "" : "max-w-7xl px-4 py-6 sm:px-6 lg:px-8")}>
        <div
          className={cn(
            "grid min-h-0 grid-cols-1",
            isModal
              ? "lg:grid-cols-[minmax(0,1fr)_360px]"
              : "gap-5 lg:grid-cols-[minmax(0,1fr)_380px]",
          )}
        >
          <section className="flex min-h-[420px] flex-col bg-background">
            <div className="flex items-center justify-between gap-3 border-b border-border/70 px-4 py-3">
              <div className="min-w-0">
                <p className="text-xs text-muted-foreground">
                  {t("explore.detail.byAuthor", { author: authorName })}
                </p>
                <h1 className="mt-1 line-clamp-1 text-sm font-semibold text-foreground">
                  {work.title}
                </h1>
              </div>
              {onClose ? (
                <button
                  type="button"
                  onClick={onClose}
                  aria-label={t("explore.detail.actions.close")}
                  className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl text-muted-foreground hover:bg-accent hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                >
                  <XIcon className="h-4 w-4" aria-hidden="true" />
                </button>
              ) : null}
            </div>

            <div className="relative flex min-h-[360px] flex-1 items-center justify-center overflow-hidden bg-[#0C0C0E] p-4 sm:p-6">
              {selectedAsset ? (
                <MediaStage asset={selectedAsset} title={selectedAsset.title || work.title} />
              ) : (
                <div className="flex h-full min-h-[320px] items-center justify-center text-muted-foreground">
                  <div className="flex flex-col items-center gap-2">
                    <ImageIcon className="h-8 w-8" aria-hidden="true" />
                    <span className="text-sm">{t("explore.detail.noMedia")}</span>
                  </div>
                </div>
              )}

              {hasMultipleAssets ? (
                <>
                  <button
                    type="button"
                    onClick={handlePrevious}
                    aria-label={t("explore.detail.actions.previous")}
                    className="absolute left-4 top-1/2 flex h-10 w-10 -translate-y-1/2 items-center justify-center rounded-xl border border-border/80 bg-popover/90 text-foreground backdrop-blur transition-colors hover:bg-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                  >
                    <CaretLeftIcon className="h-4 w-4" aria-hidden="true" />
                  </button>
                  <button
                    type="button"
                    onClick={handleNext}
                    aria-label={t("explore.detail.actions.next")}
                    className="absolute right-4 top-1/2 flex h-10 w-10 -translate-y-1/2 items-center justify-center rounded-xl border border-border/80 bg-popover/90 text-foreground backdrop-blur transition-colors hover:bg-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                  >
                    <CaretRightIcon className="h-4 w-4" aria-hidden="true" />
                  </button>
                </>
              ) : null}
            </div>

            {assets.length > 1 ? (
              <div className="flex gap-2 overflow-x-auto border-t border-border/70 bg-card/70 p-3">
                {assets.map((asset, index) => (
                  <button
                    key={asset.id}
                    type="button"
                    onClick={() => setSelectedAssetId(asset.id)}
                    aria-label={t("explore.detail.actions.selectAsset", { index: index + 1 })}
                    className={cn(
                      "h-16 w-20 shrink-0 overflow-hidden rounded-lg border bg-muted/30 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                      asset.id === selectedAsset?.id
                        ? "border-primary"
                        : "border-border/70 hover:border-border",
                    )}
                  >
                    <CdnMediaPreview
                      src={asset.url}
                      mediaType={asset.mediaType}
                      imagePreset="thumb"
                      videoPreset="thumb"
                      alt=""
                      className="h-full w-full object-cover"
                      loading="lazy"
                    />
                  </button>
                ))}
              </div>
            ) : null}
          </section>

          <aside className="min-h-0 border-t border-border/70 bg-card/80 lg:border-l lg:border-t-0">
            <div className="space-y-5 p-4 sm:p-5">
              <div>
                <div className="mb-3 flex flex-wrap gap-2">
                  {work.category ? (
                    <span className="rounded-full border border-border/70 px-2 py-1 text-[11px] text-muted-foreground">
                      {work.category}
                    </span>
                  ) : null}
                  <span className="rounded-full border border-border/70 px-2 py-1 text-[11px] text-muted-foreground">
                    {t("explore.detail.mediaCount", { count: assets.length })}
                  </span>
                </div>
                {work.description ? (
                  <p className="text-sm leading-6 text-muted-foreground">{work.description}</p>
                ) : null}
              </div>

              {selectedAsset ? (
                <>
                  <div className="grid grid-cols-1 gap-2 sm:grid-cols-3 lg:grid-cols-1">
                    <AuthGatedAction
                      size="sm"
                      onAction={handleRemix}
                      disabled={!work.remixAllowed || remixMutation.isPending}
                    >
                      <SparkleIcon className="h-4 w-4" aria-hidden="true" />
                      {work.remixAllowed
                        ? t("explore.detail.actions.remix")
                        : t("explore.detail.actions.remixUnavailable")}
                    </AuthGatedAction>
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      disabled
                      title={t("explore.detail.actions.openCanvasUnavailable")}
                    >
                      <ArrowRightIcon className="h-4 w-4" aria-hidden="true" />
                      {t("explore.detail.actions.openCanvasUnavailable")}
                    </Button>
                    <AuthGatedAction
                      size="sm"
                      variant="outline"
                      onAction={handleSave}
                      disabled={saveMutation.isPending}
                    >
                      <BookmarkSimpleIcon className="h-4 w-4" aria-hidden="true" />
                      {t("explore.detail.actions.save")}
                    </AuthGatedAction>
                  </div>
                  {isRemixReady ? (
                    <p className="text-xs leading-5 text-muted-foreground">
                      {t("explore.detail.remixReady")}
                    </p>
                  ) : null}

                  <section>
                    <h2 className="text-[11px] font-medium uppercase tracking-wider text-muted-foreground">
                      {t("explore.detail.sections.prompt")}
                    </h2>
                    <p className="mt-2 whitespace-pre-wrap break-words text-sm leading-6 text-foreground">
                      {selectedAsset.prompt ?? (
                        <span className="text-muted-foreground">
                          {t("explore.detail.promptHidden")}
                        </span>
                      )}
                    </p>
                  </section>

                  <section>
                    <h2 className="text-[11px] font-medium uppercase tracking-wider text-muted-foreground">
                      {t("explore.detail.sections.task")}
                    </h2>
                    <dl className="mt-3 space-y-2">
                      <DetailRow
                        label={t("explore.detail.task.model")}
                        value={selectedAsset.providerModel}
                      />
                      <DetailRow
                        label={t("explore.detail.task.provider")}
                        value={selectedAsset.provider}
                      />
                      <DetailRow
                        label={t("explore.detail.task.mediaType")}
                        value={t(`explore.detail.mediaTypes.${selectedAsset.mediaType}`)}
                      />
                      <DetailRow
                        label={t("explore.detail.task.dimensions")}
                        value={`${selectedAsset.width} x ${selectedAsset.height} (${getAspectRatio(selectedAsset)})`}
                      />
                      {detailRows.map((row) => (
                        <DetailRow
                          key={`${row.labelKey}-${row.value}`}
                          label={t(`explore.detail.params.${row.labelKey}`)}
                          value={row.value}
                        />
                      ))}
                    </dl>
                  </section>

                  {selectedAsset.references.length > 0 ? (
                    <section>
                      <h2 className="text-[11px] font-medium uppercase tracking-wider text-muted-foreground">
                        {t("explore.detail.sections.references")}
                      </h2>
                      <div className="mt-3 grid grid-cols-4 gap-2">
                        {selectedAsset.references.map((reference) => (
                          <div
                            key={reference.mediaId}
                            className="aspect-square overflow-hidden rounded-lg border border-border/70 bg-muted/30"
                          >
                            <CdnMediaPreview
                              src={reference.url}
                              mediaType={reference.mediaType}
                              imagePreset="thumb"
                              videoPreset="thumb"
                              alt=""
                              className="h-full w-full object-cover"
                              loading="lazy"
                            />
                          </div>
                        ))}
                      </div>
                    </section>
                  ) : null}
                </>
              ) : null}
            </div>
          </aside>
        </div>
      </div>
    </Root>
  );
}
