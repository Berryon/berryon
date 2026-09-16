import { useState } from "react";
import { CdnImage } from "@/components/common/cdn-image";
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
  const [hoveredStyleId, setHoveredStyleId] = useState<string | null>(null);
  const previewStyle =
    styles.find((style) => style.id === (hoveredStyleId ?? selectedStyleId)) ?? styles[0];
  if (!previewStyle) return null;

  return (
    <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_16rem]" data-testid={testId}>
      <fieldset className="min-w-0">
        <legend className="mb-3 font-bold text-[0.68rem] text-muted-foreground tracking-[0.16em]">
          {copy.styles}
        </legend>
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
          {styles.map((style) => (
            <StyleTile
              key={style.id}
              onHover={setHoveredStyleId}
              onSelect={onSelect}
              selected={style.id === selectedStyleId}
              style={style}
            />
          ))}
        </div>
      </fieldset>
      <figure className="min-w-0">
        <figcaption className="mb-3 font-bold text-[0.68rem] text-muted-foreground tracking-[0.16em]">
          {copy.stylePreview}
        </figcaption>
        <CdnImage
          alt={previewStyle.preview}
          className="aspect-square w-full rounded-xl border border-border object-cover"
          height={640}
          src={previewStyle.previewSrc}
          width={640}
        />
        <p className="mt-3 font-medium text-sm">{previewStyle.title}</p>
        <p className="mt-1 text-muted-foreground text-xs leading-5">{previewStyle.preview}</p>
      </figure>
    </div>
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
      aria-pressed={selected}
      className={`overflow-hidden rounded-xl border bg-background text-left transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring ${selectedClass}`}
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
        height={320}
        loading="lazy"
        src={style.previewSrc}
        width={320}
      />
      <span className="block px-2 py-2 font-medium text-xs leading-4">{style.title}</span>
    </button>
  );
}
