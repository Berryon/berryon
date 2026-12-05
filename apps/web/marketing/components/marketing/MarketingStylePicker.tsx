import { CaretDownIcon } from "@phosphor-icons/react";
import { useState } from "react";
import { CdnImage } from "@/components/common/cdn-image";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import type { MarketingStylePickerItem } from "../../data/marketing-tryout-style";

type Copy = {
  styles: string;
  stylePreview: string;
};

export function MarketingStylePicker({
  copy,
  onSelect,
  selectedStyleId,
  styles,
  testId = "marketing-style-picker",
}: {
  copy: Copy;
  onSelect: (styleId: string) => void;
  selectedStyleId: string;
  styles: readonly MarketingStylePickerItem[];
  testId?: string;
}) {
  const [open, setOpen] = useState(false);
  const [hoveredStyleId, setHoveredStyleId] = useState<string | null>(null);
  const selectedStyle = styles.find((style) => style.id === selectedStyleId) ?? styles[0];
  const previewStyle =
    styles.find((style) => style.id === (hoveredStyleId ?? selectedStyleId)) ?? selectedStyle;
  if (!selectedStyle || !previewStyle) return null;

  const handleSelect = (styleId: string) => {
    onSelect(styleId);
    setOpen(false);
    setHoveredStyleId(null);
  };

  return (
    <Popover onOpenChange={setOpen} open={open}>
      <PopoverTrigger asChild>
        <button
          aria-expanded={open}
          aria-haspopup="dialog"
          className="inline-flex h-8 max-w-full items-center gap-1.5 rounded-full border border-border bg-background px-2 text-left text-xs transition-colors hover:border-foreground/40 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
          data-testid={testId}
          type="button"
        >
          <CdnImage
            alt=""
            className="h-5 w-5 shrink-0 rounded-full object-cover"
            height={40}
            loading="lazy"
            src={selectedStyle.previewSrc}
            width={40}
          />
          <span className="text-muted-foreground">{copy.styles}</span>
          <span className="max-w-28 truncate font-medium">{selectedStyle.title}</span>
          <CaretDownIcon className="h-3 w-3 shrink-0 text-muted-foreground" />
        </button>
      </PopoverTrigger>
      <PopoverContent align="start" className="w-[min(90vw,20rem)] p-3" sideOffset={6}>
        <div className="grid grid-cols-4 gap-1.5">
          {styles.map((style) => (
            <StyleTile
              key={style.id}
              onHover={setHoveredStyleId}
              onSelect={handleSelect}
              selected={style.id === selectedStyleId}
              style={style}
            />
          ))}
        </div>
        <figure className="mt-3">
          <CdnImage
            alt={previewStyle.preview}
            className="aspect-square max-h-40 w-full rounded-lg border border-border object-cover"
            height={320}
            src={previewStyle.previewSrc}
            width={320}
          />
          <figcaption className="mt-2">
            <p className="font-medium text-sm">{previewStyle.title}</p>
            <p className="mt-0.5 text-muted-foreground text-xs leading-4">{previewStyle.preview}</p>
          </figcaption>
        </figure>
        <p className="sr-only">{copy.stylePreview}</p>
      </PopoverContent>
    </Popover>
  );
}

function StyleTile({
  onHover,
  onSelect,
  selected,
  style,
}: {
  onHover: (styleId: string | null) => void;
  onSelect: (styleId: string) => void;
  selected: boolean;
  style: MarketingStylePickerItem;
}) {
  const selectedClass = selected
    ? "border-foreground ring-1 ring-foreground"
    : "border-border hover:border-foreground/40";

  return (
    <button
      aria-label={style.title}
      aria-pressed={selected}
      className={`overflow-hidden rounded-lg border bg-background text-left transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring ${selectedClass}`}
      onBlur={() => onHover(null)}
      onClick={() => onSelect(style.id)}
      onFocus={() => onHover(style.id)}
      onMouseEnter={() => onHover(style.id)}
      onMouseLeave={() => onHover(null)}
      type="button"
    >
      <CdnImage
        alt=""
        className="aspect-square w-full object-cover"
        height={160}
        loading="lazy"
        src={style.previewSrc}
        width={160}
      />
    </button>
  );
}
