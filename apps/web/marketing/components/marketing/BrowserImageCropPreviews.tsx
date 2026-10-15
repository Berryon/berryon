import { useId } from "react";
import type { BrowserImageToolUi } from "../../data/browser-image-tools";
import {
  type BrowserImageInput,
  type CropOptions,
  calculateCropBox,
} from "../../lib/browser-image-tools";
import { SelectField } from "./BrowserImageToolControls";

type CropPreviewProps = {
  inputs: BrowserImageInput[];
  aspectRatio: string;
  defaultPosition: CropOptions["position"];
  positions: Record<string, CropOptions["position"]>;
  labels: NonNullable<BrowserImageToolUi["crop"]>;
  disabled: boolean;
  onPositionChange: (id: string, position: string) => void;
};

export function BrowserImageCropPreviews(props: CropPreviewProps) {
  return (
    <section className="border-border border-y py-4">
      <h2 className="text-sm font-medium text-foreground">{props.labels.previewTitle}</h2>
      <p className="mt-1 text-muted-foreground text-xs leading-5">{props.labels.previewNote}</p>
      <div className="mt-4 grid gap-3 sm:grid-cols-2">
        {props.inputs.map((input) => (
          <CropPreview key={input.id} input={input} {...props} />
        ))}
      </div>
    </section>
  );
}

function CropPreview({ input, ...props }: CropPreviewProps & { input: BrowserImageInput }) {
  const clipId = useId();
  const position = props.positions[input.id] ?? props.defaultPosition;
  const crop = calculateCropBox(input.width, input.height, {
    aspectRatio: props.aspectRatio === "original" ? null : Number(props.aspectRatio) || 1,
    position,
  });

  return (
    <article
      className="min-w-0 overflow-hidden rounded-xl border border-border bg-background/70"
      data-testid="browser-image-crop-preview-card"
    >
      <div className="flex aspect-4/3 max-h-72 items-center justify-center bg-muted/35 p-3">
        <svg
          aria-label={props.labels.previewAlt(input.file.name)}
          className="h-full w-full"
          role="img"
          viewBox={`${crop.x} ${crop.y} ${crop.width} ${crop.height}`}
        >
          <title>{props.labels.previewAlt(input.file.name)}</title>
          <defs>
            <clipPath id={clipId}>
              <rect {...crop} />
            </clipPath>
          </defs>
          <image
            clipPath={`url(#${clipId})`}
            href={input.objectUrl}
            width={input.width}
            height={input.height}
          />
        </svg>
      </div>
      <div className="space-y-3 p-3">
        <div>
          <p className="break-all text-sm font-medium text-foreground">{input.file.name}</p>
          <p className="mt-1 text-muted-foreground text-xs">
            {props.labels.dimensions(crop.width, crop.height)}
          </p>
        </div>
        <SelectField
          ariaLabel={`${props.labels.imagePosition}: ${input.file.name}`}
          disabled={props.disabled}
          label={props.labels.imagePosition}
          onChange={(value) => props.onPositionChange(input.id, value)}
          value={props.positions[input.id] ?? "batch"}
        >
          <option value="batch">{props.labels.useBatchPosition}</option>
          {Object.entries(props.labels.positions).map(([value, label]) => (
            <option key={value} value={value}>
              {label}
            </option>
          ))}
        </SelectField>
      </div>
    </article>
  );
}
