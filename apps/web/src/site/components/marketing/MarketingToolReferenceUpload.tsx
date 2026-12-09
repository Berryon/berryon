import type { ChangeEvent } from "react";

export type MarketingToolReferenceUploadCopy = {
  body: string;
  choose: string;
  empty: string;
  previewAlt: string;
  replace: string;
  title: string;
};

type Props = {
  copy: MarketingToolReferenceUploadCopy;
  error: string | null;
  fileName: string | null;
  inputId?: string;
  onFileChange: (file: File | null) => void;
  previewUrl: string | null;
  size?: "comparison" | "default" | "large";
};

const ACCEPTED_TYPES = ["image/png", "image/jpeg", "image/webp"];
const DEFAULT_INPUT_ID = "marketing-tool-reference-image";

export function MarketingToolReferenceUpload({
  copy,
  error,
  fileName,
  inputId = DEFAULT_INPUT_ID,
  onFileChange,
  previewUrl,
  size = "default",
}: Props) {
  const handleChange = (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.currentTarget.files?.[0] ?? null;
    // Allow re-selecting the same file, for example after removing an upload slot.
    event.currentTarget.value = "";
    onFileChange(file);
  };
  const isLarge = size === "large";
  const isComparison = size === "comparison";
  const containerClass =
    isLarge || isComparison ? "grid gap-3" : "grid gap-3 border-border border-y py-3";
  let labelClass =
    "grid min-h-36 cursor-pointer place-items-center rounded-xl border border-dashed border-border bg-background/35 p-3 text-center hover:bg-muted/35";
  const previewClass = "public-tool-reference w-full rounded-xl";
  if (isLarge) {
    labelClass =
      "grid min-h-48 cursor-pointer place-items-center overflow-hidden rounded-xl border border-dashed border-border bg-background/55 p-3 text-center transition-colors hover:bg-muted/35";
  }
  if (isComparison) {
    labelClass =
      "grid min-h-48 cursor-pointer place-items-center overflow-hidden rounded-xl border border-dashed border-border bg-background/55 p-3 text-center transition-colors hover:bg-muted/35";
  }

  return (
    <div className={`min-w-0 ${containerClass}`}>
      <label className={labelClass} htmlFor={inputId}>
        {previewUrl ? (
          <img alt={copy.previewAlt} className={previewClass} src={previewUrl} /> // cdn-image-ok: local blob URL from the user's upload
        ) : (
          <span>
            <span className="block font-medium text-sm">{copy.title}</span>
            <span className="mt-2 block text-muted-foreground text-xs leading-5">{copy.body}</span>
          </span>
        )}
        <input
          accept={ACCEPTED_TYPES.join(",")}
          className="sr-only"
          id={inputId}
          onChange={handleChange}
          type="file"
        />
      </label>
      <div className="flex items-center justify-between gap-3 text-xs">
        <span className="truncate text-muted-foreground">{fileName ?? copy.empty}</span>
        <label
          className="shrink-0 cursor-pointer rounded-full bg-muted/45 px-3 py-1 font-medium hover:bg-muted"
          htmlFor={inputId}
        >
          {fileName ? copy.replace : copy.choose}
        </label>
      </div>
      {error ? <p className="text-destructive text-xs leading-5">{error}</p> : null}
    </div>
  );
}
