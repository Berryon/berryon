import { AssetUploadInput, useAssetUpload } from "@/components/assets/asset-upload";
import { CdnImage } from "@/components/common/cdn-image";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { useAssetList } from "@/hooks/use-assets";
import {
  useAddMoodboardItems,
  useMoodboardDetail,
  useRemoveMoodboardItems,
  useUpdateMoodboard,
} from "@/hooks/use-moodboards";
import { ROUTES } from "@/lib/routes";
import {
  ArrowLeftIcon,
  ImageSquareIcon,
  PlusIcon,
  TrashIcon,
  UploadSimpleIcon,
} from "@phosphor-icons/react";
import type { MoodboardDetail } from "@repo/shared";
import { useEffect, useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import { Link, Navigate, useParams } from "react-router-dom";

const IMAGE_ACCEPT = "image/png,image/jpeg,image/jpg,image/webp,image/gif";

export function MoodboardDetailPage() {
  const { id } = useParams();
  const { t } = useTranslation("assets");

  if (!id) return <Navigate to={ROUTES.MOODBOARDS} replace />;

  return <MoodboardWorkspace moodboardId={id} t={t} />;
}

function MoodboardWorkspace({
  moodboardId,
  t,
}: {
  moodboardId: string;
  t: (key: string, options?: Record<string, unknown>) => string;
}) {
  const { data, isLoading } = useMoodboardDetail(moodboardId);
  const updateMoodboard = useUpdateMoodboard();
  const addItems = useAddMoodboardItems();
  const removeItems = useRemoveMoodboardItems();
  const { data: assetData } = useAssetList({ type: "image" });
  const [name, setName] = useState("");
  const [styleSummary, setStyleSummary] = useState("");
  const [description, setDescription] = useState("");
  const [tagsInput, setTagsInput] = useState("");

  useEffect(() => {
    if (!data) return;
    setName(data.name);
    setStyleSummary(data.styleSummary);
    setDescription(data.description);
    setTagsInput(data.tags.join(", "));
  }, [data]);

  const uploadOptions = useMemo(
    () => ({
      accept: IMAGE_ACCEPT,
      onUploaded: async (asset: { id: string; type: string }) => {
        if (asset.type !== "image") return;
        await addItems.mutateAsync({ moodboardId, assetIds: [asset.id] });
      },
    }),
    [addItems, moodboardId],
  );
  const { handleFiles, openFilePicker, inputRef } = useAssetUpload(uploadOptions);
  const existingAssetIds = new Set(data?.items.map((item) => item.assetId) ?? []);
  const availableAssets = (assetData?.items ?? []).filter(
    (asset) => asset.type === "image" && !existingAssetIds.has(asset.id),
  );

  const handleSaveMeta = async () => {
    if (!data || !name.trim()) return;
    await updateMoodboard.mutateAsync({
      moodboardId,
      name,
      styleSummary,
      description,
      tags: tagsInput
        .split(",")
        .map((tag) => tag.trim())
        .filter(Boolean),
    });
  };

  if (isLoading) {
    return (
      <div className="flex h-[calc(100vh-104px)] items-center justify-center text-sm text-muted-foreground">
        {t("moodboards.loading")}
      </div>
    );
  }

  if (!data) return <Navigate to={ROUTES.MOODBOARDS} replace />;

  return (
    <section className="flex h-[calc(100vh-104px)] min-h-[640px] w-full flex-col overflow-hidden">
      <AssetUploadInput inputRef={inputRef} handleFiles={handleFiles} accept={IMAGE_ACCEPT} />

      <header className="flex shrink-0 items-start justify-between gap-4 border-b border-border/70 pb-4">
        <div className="min-w-0">
          <Button asChild variant="ghost" size="sm" className="mb-2 h-8 rounded-full px-2">
            <Link to={ROUTES.MOODBOARDS}>
              <ArrowLeftIcon className="h-4 w-4" />
              {t("moodboards.detail.back")}
            </Link>
          </Button>
          <Input
            className="h-11 max-w-xl border-0 bg-transparent px-0 text-2xl font-semibold tracking-tight shadow-none focus-visible:ring-0"
            value={name}
            onChange={(event) => setName(event.target.value)}
            onBlur={handleSaveMeta}
            placeholder={t("moodboards.detail.namePlaceholder")}
          />
          <p className="text-sm text-muted-foreground">{t("moodboards.detail.subtitle")}</p>
        </div>
        <Button type="button" className="h-9 rounded-full px-4" onClick={handleSaveMeta}>
          {t("moodboards.detail.save")}
        </Button>
      </header>

      <div className="grid min-h-0 flex-1 grid-cols-[minmax(280px,360px)_1fr] overflow-hidden">
        <aside className="space-y-5 overflow-y-auto border-r border-border/70 py-5 pr-5">
          <div className="space-y-1.5">
            <label
              htmlFor="moodboard-style-summary"
              className="text-xs font-medium text-muted-foreground"
            >
              {t("moodboards.editor.summary")}
            </label>
            <Textarea
              id="moodboard-style-summary"
              className="min-h-32 resize-none"
              value={styleSummary}
              onChange={(event) => setStyleSummary(event.target.value)}
              onBlur={handleSaveMeta}
              placeholder={t("moodboards.detail.summaryPlaceholder")}
            />
          </div>
          <div className="space-y-1.5">
            <label
              htmlFor="moodboard-description"
              className="text-xs font-medium text-muted-foreground"
            >
              {t("moodboards.editor.notes")}
            </label>
            <Textarea
              id="moodboard-description"
              className="min-h-24 resize-none"
              value={description}
              onChange={(event) => setDescription(event.target.value)}
              onBlur={handleSaveMeta}
              placeholder={t("moodboards.detail.notesPlaceholder")}
            />
          </div>
          <div className="space-y-1.5">
            <label htmlFor="moodboard-tags" className="text-xs font-medium text-muted-foreground">
              {t("moodboards.editor.tags")}
            </label>
            <Input
              id="moodboard-tags"
              value={tagsInput}
              onChange={(event) => setTagsInput(event.target.value)}
              onBlur={handleSaveMeta}
              placeholder={t("moodboards.detail.tagsPlaceholder")}
            />
          </div>
        </aside>

        <main className="min-w-0 overflow-y-auto py-5 pl-5">
          <AddImageActions openFilePicker={openFilePicker} t={t} />
          <MoodboardImageGrid
            moodboard={data}
            removeItem={(itemId) => removeItems.mutate({ moodboardId, itemIds: [itemId] })}
            t={t}
          />
          <AssetPicker
            assets={availableAssets}
            addAsset={(assetId) => addItems.mutate({ moodboardId, assetIds: [assetId] })}
            t={t}
          />
        </main>
      </div>
    </section>
  );
}

function AddImageActions({
  openFilePicker,
  t,
}: {
  openFilePicker: () => void;
  t: (key: string, options?: Record<string, unknown>) => string;
}) {
  return (
    <div className="mb-5 grid grid-cols-[repeat(auto-fit,minmax(180px,1fr))] gap-3">
      <button
        type="button"
        className="rounded-lg border border-border bg-card/55 p-4 text-left transition-colors hover:bg-accent/60"
        onClick={openFilePicker}
      >
        <UploadSimpleIcon className="h-5 w-5 text-primary" />
        <p className="mt-3 text-sm font-semibold text-foreground">
          {t("moodboards.detail.uploadImage")}
        </p>
        <p className="mt-1 text-xs leading-5 text-muted-foreground">
          {t("moodboards.detail.uploadImageDesc")}
        </p>
      </button>
      <div className="rounded-lg border border-border bg-card/35 p-4 text-left">
        <ImageSquareIcon className="h-5 w-5 text-primary" />
        <p className="mt-3 text-sm font-semibold text-foreground">
          {t("moodboards.detail.pickAssets")}
        </p>
        <p className="mt-1 text-xs leading-5 text-muted-foreground">
          {t("moodboards.detail.pickAssetsDesc")}
        </p>
      </div>
    </div>
  );
}

function MoodboardImageGrid({
  moodboard,
  removeItem,
  t,
}: {
  moodboard: MoodboardDetail;
  removeItem: (itemId: string) => void;
  t: (key: string, options?: Record<string, unknown>) => string;
}) {
  if (moodboard.items.length === 0) {
    return (
      <div className="mb-6 flex min-h-80 items-center justify-center rounded-lg border border-dashed border-border bg-card/25 text-center">
        <div>
          <ImageSquareIcon className="mx-auto h-8 w-8 text-muted-foreground" />
          <p className="mt-3 text-sm font-medium text-foreground">
            {t("moodboards.detail.emptyImages")}
          </p>
          <p className="mt-1 text-xs text-muted-foreground">
            {t("moodboards.detail.emptyImagesDesc")}
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="mb-7 grid grid-cols-[repeat(auto-fill,minmax(180px,1fr))] gap-3">
      {moodboard.items.map((item) => (
        <article
          key={item.id}
          className="group relative overflow-hidden rounded-lg border border-border bg-card"
        >
          <div className="aspect-square bg-muted">
            <CdnImage
              src={item.image.thumbnailUrl ?? item.image.url}
              alt={item.image.title}
              className="h-full w-full object-cover"
            />
          </div>
          <button
            type="button"
            className="absolute right-2 top-2 flex h-8 w-8 items-center justify-center rounded-md bg-background/90 text-muted-foreground opacity-0 shadow-sm transition-opacity hover:text-destructive group-hover:opacity-100"
            onClick={() => removeItem(item.id)}
            aria-label={t("moodboards.detail.removeImage")}
          >
            <TrashIcon className="h-4 w-4" />
          </button>
        </article>
      ))}
    </div>
  );
}

function AssetPicker({
  assets,
  addAsset,
  t,
}: {
  assets: Array<{
    id: string;
    title: string;
    r2Url?: string | null;
    thumbnailR2Url?: string | null;
  }>;
  addAsset: (assetId: string) => void;
  t: (key: string, options?: Record<string, unknown>) => string;
}) {
  return (
    <section className="border-t border-border/70 pt-5">
      <div className="mb-3 flex items-center justify-between gap-3">
        <h2 className="text-sm font-semibold text-foreground">
          {t("moodboards.detail.addFromAssets")}
        </h2>
        <span className="text-xs text-muted-foreground">
          {t("moodboards.detail.availableCount", { count: assets.length })}
        </span>
      </div>
      {assets.length > 0 ? (
        <div className="grid grid-cols-[repeat(auto-fill,minmax(120px,1fr))] gap-3">
          {assets.map((asset) => (
            <button
              key={asset.id}
              type="button"
              className="overflow-hidden rounded-lg border border-border bg-card text-left transition-colors hover:border-primary/60"
              onClick={() => addAsset(asset.id)}
            >
              <div className="aspect-square bg-muted">
                <CdnImage
                  src={asset.thumbnailR2Url ?? asset.r2Url ?? ""}
                  alt={asset.title}
                  className="h-full w-full object-cover"
                />
              </div>
              <div className="truncate px-2 py-1.5 text-xs text-muted-foreground">
                <PlusIcon className="mr-1 inline h-3.5 w-3.5" />
                {asset.title}
              </div>
            </button>
          ))}
        </div>
      ) : (
        <p className="rounded-lg border border-dashed border-border px-4 py-8 text-center text-sm text-muted-foreground">
          {t("moodboards.detail.noAvailableAssets")}
        </p>
      )}
    </section>
  );
}
