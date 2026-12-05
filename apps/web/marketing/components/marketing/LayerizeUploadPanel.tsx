import { ImageSquareIcon, UploadSimpleIcon, XIcon } from "@phosphor-icons/react";
import { useId, useState } from "react";
import { layerizeUploadCopy } from "../../data/locales/layerize-upload";
import type { MarketingLocale } from "../../lib/i18n";

const ACCEPTED_TYPES = ["image/png", "image/jpeg", "image/webp"];

type Props = {
  locale?: MarketingLocale;
  disabled: boolean;
  error: string | null;
  fileName: string | null;
  onFileChange: (file: File | null) => void;
  previewUrl: string | null;
};

export function LayerizeUploadPanel({
  disabled,
  error,
  fileName,
  locale = "en",
  onFileChange,
  previewUrl,
}: Props) {
  const copy = layerizeUploadCopy[locale];
  const inputId = useId();
  const [isDragging, setIsDragging] = useState(false);

  const receiveFiles = (files: FileList | null) => {
    setIsDragging(false);
    onFileChange(files?.[0] ?? null);
  };

  return (
    <div className="grid gap-3">
      <div className="flex items-center justify-between gap-3">
        <p className="flex items-center gap-2 font-semibold text-sm">
          <ImageSquareIcon className="h-4 w-4 text-muted-foreground" />
          {copy.original}
        </p>
        {fileName ? (
          <button
            aria-label={copy.remove}
            className="inline-flex h-8 w-8 items-center justify-center rounded-full text-muted-foreground transition hover:bg-black/5 hover:text-foreground"
            disabled={disabled}
            onClick={() => onFileChange(null)}
            type="button"
          >
            <XIcon className="h-4 w-4" />
          </button>
        ) : null}
      </div>

      <label
        className={[
          "public-tool-reference group relative grid h-60 cursor-pointer place-items-center overflow-hidden rounded-2xl border border-dashed p-5 text-center transition duration-300",
          isDragging
            ? "border-foreground bg-black/4"
            : "border-black/12 bg-white hover:border-black/25 hover:bg-black/2",
          disabled ? "pointer-events-none opacity-65" : "",
        ].join(" ")}
        htmlFor={inputId}
        onDragEnter={(event) => {
          event.preventDefault();
          setIsDragging(true);
        }}
        onDragLeave={(event) => {
          event.preventDefault();
          if (event.currentTarget.contains(event.relatedTarget as Node | null)) return;
          setIsDragging(false);
        }}
        onDragOver={(event) => {
          event.preventDefault();
          event.dataTransfer.dropEffect = "copy";
        }}
        onDrop={(event) => {
          event.preventDefault();
          receiveFiles(event.dataTransfer.files);
        }}
      >
        {previewUrl ? (
          <>
            <img
              alt={copy.selectedAlt}
              className="public-tool-media absolute inset-0 p-4"
              src={previewUrl}
            />
            <span className="absolute right-3 bottom-3 rounded-full border border-white/10 bg-black/75 px-3 py-1.5 font-semibold text-white text-xs backdrop-blur-md">
              {copy.replace}
            </span>
          </>
        ) : (
          <span className="max-w-xs">
            <span className="mx-auto grid h-14 w-14 place-items-center rounded-2xl border border-black/8 bg-[#f7f6f4] text-foreground transition group-hover:-translate-y-1 group-hover:bg-primary group-hover:text-primary-foreground">
              <UploadSimpleIcon className="h-6 w-6" />
            </span>
            <span className="mt-5 block font-serif text-2xl">{copy.drop}</span>
            <span className="mt-2 block text-muted-foreground text-sm leading-6">
              {copy.formats}
            </span>
          </span>
        )}
        <input
          accept={ACCEPTED_TYPES.join(",")}
          className="sr-only"
          disabled={disabled}
          id={inputId}
          onChange={(event) => receiveFiles(event.currentTarget.files)}
          type="file"
        />
      </label>

      <div className="flex min-h-5 items-center justify-between gap-4 text-xs">
        <span className="truncate text-muted-foreground">{fileName ?? copy.local}</span>
        <span className="shrink-0 text-muted-foreground">{copy.automatic}</span>
      </div>
      {error ? <p className="text-destructive text-sm leading-6">{error}</p> : null}
    </div>
  );
}
