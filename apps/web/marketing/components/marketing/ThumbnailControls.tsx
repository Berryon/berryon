import {
  type ThumbnailOptions,
  type ThumbnailRatio,
  thumbnailRatioSchema,
  thumbnailStyleSchema,
} from "@repo/shared";
import { CdnImage } from "@/components/common/cdn-image";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { thumbnailCopy } from "../../data/locales/thumbnail";
import {
  getLocalizedThumbnailExamples,
  thumbnailExampleCopy,
} from "../../data/locales/thumbnail-examples";
import type { MarketingLocale } from "../../lib/i18n";

export function ThumbnailControls({
  locale,
  options,
  ratio,
  brief,
  disabled,
  onOptions,
  onRatio,
  onBrief,
  onReset,
}: {
  locale: MarketingLocale;
  options: ThumbnailOptions;
  ratio: ThumbnailRatio;
  brief: string;
  disabled: boolean;
  onOptions: (options: ThumbnailOptions) => void;
  onRatio: (ratio: ThumbnailRatio) => void;
  onBrief: (brief: string) => void;
  onReset: () => void;
}) {
  const copy = thumbnailCopy[locale];
  const example = getLocalizedThumbnailExamples(locale).find(
    (item) => item.style === options.style,
  )!;
  const exampleCopy = thumbnailExampleCopy[locale];
  const adapting = options.mode === "adapt";
  return (
    <div className="space-y-5">
      {adapting ? (
        <div className="rounded-xl border border-border bg-muted p-4">
          <h2 className="font-semibold">{copy.adapting}</h2>
          <p className="mt-2 text-sm leading-6 text-muted-foreground">{copy.adaptNote}</p>
          <button
            type="button"
            className="mt-3 text-sm underline underline-offset-4 disabled:opacity-50"
            onClick={onReset}
            disabled={disabled}
          >
            {copy.reset}
          </button>
        </div>
      ) : (
        <>
          <div className="space-y-2">
            <Label htmlFor="thumbnail-brief">{copy.topic}</Label>
            <Textarea
              id="thumbnail-brief"
              value={brief}
              maxLength={1000}
              placeholder={copy.placeholder}
              onChange={(event) => onBrief(event.target.value)}
              disabled={disabled}
              className="public-tool-textarea bg-background"
            />
          </div>
          <div className="space-y-2">
            <Label htmlFor="thumbnail-headline">{copy.headline}</Label>
            <Input
              id="thumbnail-headline"
              value={options.headline}
              maxLength={80}
              onChange={(event) => onOptions({ ...options, headline: event.target.value })}
              disabled={disabled}
              aria-describedby="thumbnail-headline-hint"
            />
            <p id="thumbnail-headline-hint" className="text-xs leading-5 text-muted-foreground">
              {copy.headlineHint}
            </p>
          </div>
          <div className="space-y-2">
            <Label htmlFor="thumbnail-style">{copy.style}</Label>
            <Select
              value={options.style}
              onValueChange={(value) =>
                onOptions({ ...options, style: thumbnailStyleSchema.parse(value) })
              }
              disabled={disabled}
            >
              <SelectTrigger id="thumbnail-style" className="w-full">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {thumbnailStyleSchema.options.map((style) => (
                  <SelectItem key={style} value={style}>
                    {copy.styles[style]}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <a
              href={`#example-${options.style}`}
              className="flex items-center gap-3 rounded-lg border border-border p-2"
            >
              <CdnImage
                src={example.cover}
                alt={copy.styles[options.style]}
                width={example.width}
                height={example.height}
                loading="lazy"
                className="h-24 w-28 max-w-[45%] rounded object-contain"
              />
              <span className="text-xs leading-5 text-muted-foreground">
                {exampleCopy.cover}: {copy.styles[options.style]}
              </span>
            </a>
          </div>
        </>
      )}
      <div className="space-y-2">
        <Label htmlFor="thumbnail-format">{copy.format}</Label>
        <Select
          value={ratio}
          onValueChange={(value) => onRatio(thumbnailRatioSchema.parse(value))}
          disabled={disabled}
        >
          <SelectTrigger id="thumbnail-format" className="w-full">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {thumbnailRatioSchema.options.map((format) => (
              <SelectItem key={format} value={format}>
                {copy.formats[format]}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        <p className="text-xs leading-5 text-muted-foreground">{copy.formatNote}</p>
      </div>
    </div>
  );
}
