import {
  AssetDropOverlay,
  AssetUploadInput,
  useAssetDropZone,
  useAssetUpload,
} from "@/components/assets/asset-upload";
import { CdnImage } from "@/components/common/cdn-image";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { ImageIcon, TrashIcon, UploadSimpleIcon } from "@phosphor-icons/react";
import type { BrandBrief, BrandReference } from "@repo/shared";
import { useTranslation } from "react-i18next";

interface BrandReferenceAssetsProps {
  title: string;
  description: string;
  uploadLabel: string;
  emptyTitle: string;
  emptyDescription: string;
  defaultType: BrandReference["type"];
  references: BrandReference[];
  onChange: (updater: (current: BrandBrief) => BrandBrief) => void;
}

export function BrandReferenceAssets({
  title,
  description,
  uploadLabel,
  emptyTitle,
  emptyDescription,
  defaultType,
  references,
  onChange,
}: BrandReferenceAssetsProps) {
  const { t } = useTranslation("canvas");
  const { handleFiles, inputRef, isUploading, openFilePicker } = useAssetUpload({
    accept: "image/*",
    onUploaded: (asset) => {
      const url = asset.r2Url;
      if (!url) throw new Error(t("brandSetup.references.uploadFailed"));
      onChange((current) => ({
        ...current,
        references: [
          ...current.references,
          {
            id: asset.id,
            type: defaultType,
            url,
            note: asset.title,
            useAsGenerationReference: true,
          },
        ],
      }));
    },
  });
  const { dropZoneProps, isDragging } = useAssetDropZone({
    handleFiles,
    disabled: isUploading,
  });

  return (
    <section
      {...dropZoneProps}
      className={cn(
        "relative rounded-lg border border-border bg-card p-4 transition-colors",
        isDragging && "border-ring bg-accent/30",
      )}
    >
      <AssetDropOverlay visible={isDragging} label={t("brandSetup.references.dropActive")} />
      <div className="mb-4 flex items-start justify-between gap-3">
        <div>
          <h2 className="text-sm font-semibold">{title}</h2>
          <p className="mt-1 text-xs leading-5 text-muted-foreground">{description}</p>
        </div>
        <Button
          type="button"
          variant="secondary"
          size="sm"
          className="shrink-0"
          disabled={isUploading}
          onClick={openFilePicker}
        >
          <UploadSimpleIcon className="mr-2 h-4 w-4" />
          {uploadLabel}
        </Button>
        <AssetUploadInput inputRef={inputRef} handleFiles={handleFiles} accept="image/*" />
      </div>

      {references.length > 0 ? (
        <div className="grid grid-cols-2 gap-3">
          {references.map((reference) => (
            <ReferenceCard key={reference.id} reference={reference} onChange={onChange} />
          ))}
        </div>
      ) : (
        <div className="flex min-h-40 flex-col items-center justify-center rounded-lg border border-dashed border-border bg-background/60 px-4 py-8 text-center">
          <ImageIcon className="h-8 w-8 text-muted-foreground" />
          <p className="mt-3 text-sm font-medium">{emptyTitle}</p>
          <p className="mt-1 max-w-xs text-xs leading-5 text-muted-foreground">
            {emptyDescription}
          </p>
          <p className="mt-2 text-[11px] text-muted-foreground">
            {t("brandSetup.references.dropHint")}
          </p>
        </div>
      )}
    </section>
  );
}

function ReferenceCard({
  reference,
  onChange,
}: {
  reference: BrandReference;
  onChange: (updater: (current: BrandBrief) => BrandBrief) => void;
}) {
  const { t } = useTranslation("canvas");

  return (
    <div className="relative overflow-hidden rounded-lg border border-border bg-muted">
      <div className="aspect-[4/3]">
        <CdnImage
          src={reference.url}
          alt={reference.note ?? ""}
          className="h-full w-full object-cover"
        />
      </div>
      <Button
        type="button"
        variant="secondary"
        size="icon"
        aria-label={t("brandSetup.references.delete")}
        className="absolute right-2 top-2 h-8 w-8"
        onClick={() =>
          onChange((current) => ({
            ...current,
            references: current.references.filter((item) => item.id !== reference.id),
          }))
        }
      >
        <TrashIcon className="h-4 w-4" />
      </Button>
    </div>
  );
}
