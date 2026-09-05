import type { ChangeEvent } from "react";
import type { MarketingToolRunnerCopy } from "./marketing-tool-runner-types";

type Props = {
  copy: MarketingToolRunnerCopy["referenceUpload"];
  error: string | null;
  fileName: string | null;
  onFileChange: (file: File | null) => void;
  previewUrl: string | null;
  size?: "comparison" | "default" | "large";
};

const ACCEPTED_TYPES = ["image/png", "image/jpeg", "image/webp"];

export function MarketingToolReferenceUpload({
  copy,
  error,
  fileName,
  onFileChange,
  previewUrl,
  size = "default",
}: Props) {
  const handleChange = (event: ChangeEvent<HTMLInputElement>) => {
    onFileChange(event.currentTarget.files?.[0] ?? null);
  };
  const isLarge = size === "large";
  const isComparison = size === "comparison";
  const containerClass =
    isLarge || isComparison ? "grid gap-3" : "grid gap-3 border-border border-y py-3";
  let labelClass =
    "grid min-h-36 cursor-pointer place-items-center rounded-xl border border-dashed border-border bg-background/35 p-3 text-center hover:bg-muted/35";
  let previewClass = "max-h-44 w-full rounded-md object-contain";
  if (isLarge) {
    labelClass =
      "grid min-h-72 cursor-pointer place-items-center rounded-[1.25rem] border border-dashed border-border bg-background/55 p-5 text-center transition-colors hover:bg-muted/35";
    previewClass = "max-h-72 w-full rounded-xl object-contain";
  }
  if (isComparison) {
    labelClass =
      "grid min-h-80 cursor-pointer place-items-center rounded-[1.25rem] border border-dashed border-border bg-background/55 p-5 text-center transition-colors hover:bg-muted/35 lg:min-h-128";
    previewClass = "max-h-80 w-full rounded-xl object-contain lg:max-h-128";
  }

  return (
    <div className={containerClass}>
      <label className={labelClass} htmlFor="marketing-tool-reference-image">
        {previewUrl ? (
          <img alt={copy.previewAlt} className={previewClass} src={previewUrl} />
        ) : (
          <span>
            <span className="block font-medium text-sm">{copy.title}</span>
            <span className="mt-2 block text-muted-foreground text-xs leading-5">{copy.body}</span>
          </span>
        )}
        <input
          accept={ACCEPTED_TYPES.join(",")}
          className="sr-only"
          id="marketing-tool-reference-image"
          onChange={handleChange}
          type="file"
        />
      </label>
      <div className="flex items-center justify-between gap-3 text-xs">
        <span className="truncate text-muted-foreground">{fileName ?? copy.empty}</span>
        <label
          className="shrink-0 cursor-pointer rounded-full bg-muted/45 px-3 py-1 font-medium hover:bg-muted"
          htmlFor="marketing-tool-reference-image"
        >
          {fileName ? copy.replace : copy.choose}
        </label>
      </div>
      {error ? <p className="text-destructive text-xs leading-5">{error}</p> : null}
    </div>
  );
}
