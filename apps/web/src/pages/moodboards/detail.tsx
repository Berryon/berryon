import {
  ArrowLeftIcon,
  ImageSquareIcon,
  LinkSimpleIcon,
  TrashIcon,
  UploadSimpleIcon,
} from "@phosphor-icons/react";
import type { MoodboardDetail } from "@repo/shared";
import { useEffect, useMemo, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { Link, Navigate, useParams } from "react-router";
import {
  AssetDropOverlay,
  AssetUploadInput,
  useAssetDropZone,
  useAssetUpload,
} from "@/components/assets/asset-upload";
import { Skeleton } from "@/components/common/berryon-loader";
import { CdnImage } from "@/components/common/cdn-image";
import { AppContentShell } from "@/components/layout/app-content-shell";
import { Button } from "@/components/ui/button";
import { useAssetList } from "@/hooks/use-assets";
import {
  useAddMoodboardFromUrl,
  useAddMoodboardItems,
  useMoodboardDetail,
  useRemoveMoodboardItems,
  useUpdateMoodboard,
} from "@/hooks/use-moodboards";
import { isComposingKey } from "@/lib/ime-keyboard";
import { queryContentState } from "@/lib/query-content-state";
import { ROUTES } from "@/lib/routes";
import { AddFromUrlDialog, AssetPickerDialog, type MoodboardAssetOption } from "./detail-dialogs";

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
  const addFromUrl = useAddMoodboardFromUrl();
  const removeItems = useRemoveMoodboardItems();
  const assetQuery = useAssetList({ type: "image" });
  const [name, setName] = useState("");
  const [assetPickerOpen, setAssetPickerOpen] = useState(false);
  const [linkDialogOpen, setLinkDialogOpen] = useState(false);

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
  const { handleFiles, isUploading, openFilePicker, inputRef } = useAssetUpload(uploadOptions);
  const { dropZoneProps, isDragging } = useAssetDropZone({
    handleFiles,
    disabled: isUploading || addItems.isPending,
  });
  const existingAssetIds = new Set(data?.items.map((item) => item.assetId) ?? []);
  const availableAssets: MoodboardAssetOption[] = (assetQuery.data?.items ?? []).filter(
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
      <AppContentShell variant="workspace" aria-busy="true" aria-label={t("moodboards.loading")}>
        <div className="border-b border-border pb-6">
          <Skeleton className="mx-auto h-10 w-56" />
        </div>
        <div className="my-8 grid grid-cols-[repeat(auto-fit,minmax(220px,1fr))] gap-3">
          {["upload", "link", "assets"].map((id) => (
            <Skeleton key={id} className="h-24" />
          ))}
        </div>
        <div className="grid grid-cols-[repeat(auto-fill,minmax(180px,1fr))] gap-3">
          {["first", "second", "third"].map((id) => (
            <Skeleton key={id} className="aspect-square" />
          ))}
        </div>
      </AppContentShell>
    );
  }

  if (!data) return <Navigate to={ROUTES.MOODBOARDS} replace />;

  const handleAddAssets = async (assetIds: string[]) => {
    await addItems.mutateAsync({ moodboardId, assetIds });
  };

  const handleAddFromUrl = async (url: string) => {
    await addFromUrl.mutateAsync({ moodboardId, url });
  };

  return (
    <AppContentShell variant="workspace">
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

      <main
        {...dropZoneProps}
        className="relative min-h-0 flex-1 overflow-y-auto py-8 transition-colors"
      >
        <AssetDropOverlay
          visible={isDragging}
          label={t("moodboards.detail.dropImages")}
          className="inset-x-3 inset-y-6"
        />
        <AddImageActions
          openFilePicker={openFilePicker}
          openLinkDialog={() => setLinkDialogOpen(true)}
          openAssetPicker={() => setAssetPickerOpen(true)}
          t={t}
        />
        <MoodboardImageGrid
          moodboard={data}
          removeItem={(itemId) => removeItems.mutate({ moodboardId, itemIds: [itemId] })}
          t={t}
        />
        <AddFromUrlDialog
          open={linkDialogOpen}
          onClose={() => setLinkDialogOpen(false)}
          onSubmit={handleAddFromUrl}
          pending={addFromUrl.isPending}
          t={t}
        />
        <AssetPickerDialog
          open={assetPickerOpen}
          onClose={() => setAssetPickerOpen(false)}
          assets={availableAssets}
          state={queryContentState(assetQuery.data, assetQuery.isError)}
          onRetry={() => void assetQuery.refetch()}
          onSubmit={handleAddAssets}
          pending={addItems.isPending}
          t={t}
        />
      </main>
    </AppContentShell>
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
      <input
        ref={inputRef}
        className="h-auto max-w-full border-0 bg-transparent p-0 text-center text-4xl font-semibold leading-tight tracking-tight text-foreground outline-hidden placeholder:text-muted-foreground"
        value={value}
        onChange={(event) => onChange(event.target.value)}
        onBlur={() => {
          void onSave();
          setEditing(false);
        }}
        onKeyDown={(event) => {
          if (isComposingKey(event.nativeEvent)) return;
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
      className="max-w-full cursor-text rounded-md border-b border-dashed border-transparent px-1 pb-1 text-center text-4xl font-semibold leading-tight tracking-tight text-foreground transition-colors hover:border-muted-foreground/70 focus-visible:border-muted-foreground/70 focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-ring"
      onClick={() => setEditing(true)}
    >
      <span className="wrap-break-word">{displayValue}</span>
    </button>
  );
}

function AddImageActions({
  openFilePicker,
  openLinkDialog,
  openAssetPicker,
  t,
}: {
  openFilePicker: () => void;
  openLinkDialog: () => void;
  openAssetPicker: () => void;
  t: (key: string, options?: Record<string, unknown>) => string;
}) {
  return (
    <div className="mb-8 grid grid-cols-[repeat(auto-fit,minmax(220px,1fr))] gap-3">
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
      <button
        type="button"
        className="rounded-lg border border-border bg-card/55 p-4 text-left transition-colors hover:bg-accent/60"
        onClick={openLinkDialog}
      >
        <LinkSimpleIcon className="h-5 w-5 text-primary" />
        <p className="mt-3 text-sm font-semibold text-foreground">
          {t("moodboards.detail.linkImage")}
        </p>
        <p className="mt-1 text-xs leading-5 text-muted-foreground">
          {t("moodboards.detail.linkImageDesc")}
        </p>
      </button>
      <button
        type="button"
        className="rounded-lg border border-border bg-card/55 p-4 text-left transition-colors hover:bg-accent/60"
        onClick={openAssetPicker}
      >
        <ImageSquareIcon className="h-5 w-5 text-primary" />
        <p className="mt-3 text-sm font-semibold text-foreground">
          {t("moodboards.detail.pickAssets")}
        </p>
        <p className="mt-1 text-xs leading-5 text-muted-foreground">
          {t("moodboards.detail.pickAssetsDesc")}
        </p>
      </button>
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
            className="absolute right-2 top-2 flex h-8 w-8 items-center justify-center rounded-md bg-background/90 text-muted-foreground opacity-0 shadow-xs transition-opacity hover:text-destructive group-hover:opacity-100"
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
