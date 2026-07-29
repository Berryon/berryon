import { CdnImage } from "@/components/common/cdn-image";
import { Button } from "@/components/ui/button";
import { ImageIcon, TrashIcon, UploadSimpleIcon } from "@phosphor-icons/react";
import type { BrandBrief, BrandReference } from "@repo/shared";
import { useRef } from "react";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";

const MAX_LOCAL_REFERENCE_SIZE = 2 * 1024 * 1024;

function createReferenceId() {
  if (typeof crypto !== "undefined" && "randomUUID" in crypto) {
    return crypto.randomUUID();
  }
  return `brand-ref-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

function readFileAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(file);
  });
}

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
  const fileInputRef = useRef<HTMLInputElement>(null);

  const handleFiles = async (files: FileList | null) => {
    if (!files) return;
    const addedReferences: BrandReference[] = [];

    for (const file of Array.from(files)) {
      if (!file.type.startsWith("image/")) continue;
      if (file.size > MAX_LOCAL_REFERENCE_SIZE) {
        toast.error(
          t("brandSetup.references.fileTooLarge", {
            size: Math.round(MAX_LOCAL_REFERENCE_SIZE / 1024 / 1024),
          }),
        );
        continue;
      }

      addedReferences.push({
        id: createReferenceId(),
        type: defaultType,
        url: await readFileAsDataUrl(file),
        note: file.name,
        useAsGenerationReference: true,
      });
    }

    if (addedReferences.length > 0) {
      onChange((current) => ({
        ...current,
        references: [...current.references, ...addedReferences],
      }));
    }
  };

  return (
    <section className="rounded-lg border border-border bg-card p-4">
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
          onClick={() => fileInputRef.current?.click()}
        >
          <UploadSimpleIcon className="mr-2 h-4 w-4" />
          {uploadLabel}
        </Button>
        <input
          ref={fileInputRef}
          type="file"
          className="hidden"
          accept="image/*"
          multiple
          onChange={(event) => {
            handleFiles(event.target.files);
            event.target.value = "";
          }}
        />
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
