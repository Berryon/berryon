import { AssetUploadInput, useAssetUpload } from "@/components/assets/asset-upload";
import { CdnImage } from "@/components/common/cdn-image";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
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
import { useEffect, useMemo, useRef, useState } from "react";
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

  useEffect(() => {
    if (!data) return;
    setName(data.name);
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

  const handleSaveName = async () => {
    if (!data) return;
    const nextName = name.trim();
    if (!nextName) {
      setName(data.name);
      return;
    }
    if (nextName === data.name) return;
    await updateMoodboard.mutateAsync({
      moodboardId,
      name: nextName,
    });
    setName(nextName);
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

      <header className="relative shrink-0 border-b border-border/70 pb-6">
        <Button
          asChild
          variant="ghost"
          size="sm"
          className="absolute left-0 top-1 h-8 rounded-full px-2"
        >
          <Link to={ROUTES.MOODBOARDS}>
            <ArrowLeftIcon className="h-4 w-4" />
            {t("moodboards.detail.back")}
          </Link>
        </Button>

        <div className="mx-auto flex max-w-2xl flex-col items-center text-center">
          <EditableMoodboardTitle
            value={name}
            onChange={setName}
            onSave={handleSaveName}
            onCancel={() => setName(data.name)}
            placeholder={t("moodboards.detail.namePlaceholder")}
          />
        </div>
      </header>

      <main className="min-h-0 flex-1 overflow-y-auto py-8">
        <div className="mx-auto max-w-6xl">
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
        </div>
      </main>
    </section>
  );
}

function EditableMoodboardTitle({
  value,
  onChange,
  onSave,
  onCancel,
  placeholder,
}: {
  value: string;
  onChange: (value: string) => void;
  onSave: () => Promise<void>;
  onCancel: () => void;
  placeholder: string;
}) {
  const [editing, setEditing] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);
  const displayValue = value.trim() || placeholder;

  useEffect(() => {
    if (!editing) return;
    inputRef.current?.focus();
    inputRef.current?.select();
  }, [editing]);

  if (editing) {
    return (
      <Input
        ref={inputRef}
        className="h-auto max-w-full border-0 bg-transparent p-0 text-center text-4xl font-semibold tracking-tight shadow-none focus-visible:ring-0"
        value={value}
        onChange={(event) => onChange(event.target.value)}
        onBlur={() => {
          void onSave();
          setEditing(false);
        }}
        onKeyDown={(event) => {
          if (event.key === "Enter") {
            event.preventDefault();
            event.currentTarget.blur();
          }
          if (event.key === "Escape") {
            event.preventDefault();
            onCancel();
            setEditing(false);
          }
        }}
        placeholder={placeholder}
      />
    );
  }

  return (
    <button
      type="button"
      className="max-w-full cursor-text rounded-md border-b border-dashed border-transparent px-1 pb-1 text-center text-4xl font-semibold leading-tight tracking-tight text-foreground transition-colors hover:border-muted-foreground/70 focus-visible:border-muted-foreground/70 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
      onClick={() => setEditing(true)}
    >
      <span className="break-words">{displayValue}</span>
    </button>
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
    <div className="mx-auto mb-8 grid max-w-3xl grid-cols-[repeat(auto-fit,minmax(220px,1fr))] gap-3">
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
    <section className="border-t border-border/70 pt-6">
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
