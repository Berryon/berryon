import { CropIcon, ImageSquareIcon } from "@phosphor-icons/react";
import type { ReactNode } from "react";
import {
  BROWSER_IMAGE_FORMAT_LABELS,
  type BrowserImageFormat,
  type BrowserImageToolPage,
} from "../../data/browser-image-tools";
import type { CropOptions, SplitOptions, TransformOptions } from "../../lib/browser-image-tools";
import { FOCUS_RING } from "./image-tools-ui";

const FORMAT_OPTIONS = ["image/png", "image/jpeg", "image/webp"] as const;
const ASPECT_OPTIONS = [
  { label: "Original", value: "original" },
  { label: "1:1 Square", value: "1" },
  { label: "4:5 Portrait", value: "0.8" },
  { label: "16:9 Wide", value: "1.7777777778" },
  { label: "9:16 Story", value: "0.5625" },
] as const;

type ControlProps = {
  page: BrowserImageToolPage;
  aspectRatio: string;
  cropPosition: CropOptions["position"];
  flipHorizontal: boolean;
  flipVertical: boolean;
  keepAspectRatio: boolean;
  resizeHeight: string;
  resizeScale: string;
  resizeWidth: string;
  rotation: TransformOptions["rotation"];
  splitColumns: string;
  splitHeight: string;
  splitMode: SplitOptions["mode"];
  splitRows: string;
  setAspectRatio: (value: string) => void;
  setCropPosition: (value: CropOptions["position"]) => void;
  setFlipHorizontal: (value: boolean) => void;
  setFlipVertical: (value: boolean) => void;
  setKeepAspectRatio: (value: boolean) => void;
  setResizeHeight: (value: string) => void;
  setResizeScale: (value: string) => void;
  setResizeWidth: (value: string) => void;
  setRotation: (value: TransformOptions["rotation"]) => void;
  setSplitColumns: (value: string) => void;
  setSplitHeight: (value: string) => void;
  setSplitMode: (value: SplitOptions["mode"]) => void;
  setSplitRows: (value: string) => void;
};

export function ToolSpecificControls(props: ControlProps) {
  if (props.page.kind === "crop") {
    return (
      <>
        <SelectField
          label={props.page.ui?.crop?.ratio ?? "Crop ratio"}
          onChange={props.setAspectRatio}
          value={props.aspectRatio}
        >
          {ASPECT_OPTIONS.map((option) => (
            <option key={option.value} value={option.value}>
              {option.label}
            </option>
          ))}
        </SelectField>
        <SelectField
          label={props.page.ui?.crop?.defaultPosition ?? "Default crop position"}
          onChange={(value) => props.setCropPosition(value as CropOptions["position"])}
          value={props.cropPosition}
        >
          {["center", "top", "bottom", "left", "right"].map((position) => (
            <option key={position} value={position}>
              {props.page.ui?.crop?.positions[position as CropOptions["position"]] ?? position}
            </option>
          ))}
        </SelectField>
      </>
    );
  }

  if (props.page.kind === "resize") {
    return (
      <>
        <div className="grid gap-3 sm:grid-cols-2">
          <InputField
            label="Width"
            onChange={props.setResizeWidth}
            placeholder="Auto"
            value={props.resizeWidth}
          />
          <InputField
            label="Height"
            onChange={props.setResizeHeight}
            placeholder="Auto"
            value={props.resizeHeight}
          />
        </div>
        <InputField
          label="Scale percent"
          onChange={props.setResizeScale}
          value={props.resizeScale}
        />
        <CheckboxField
          checked={props.keepAspectRatio}
          label="Keep aspect ratio"
          onChange={props.setKeepAspectRatio}
        />
      </>
    );
  }

  if (props.page.kind === "split") {
    return (
      <>
        <SelectField
          label="Split mode"
          onChange={(value) => props.setSplitMode(value as SplitOptions["mode"])}
          value={props.splitMode}
        >
          <option value="height">Target part height</option>
          <option value="grid">Rows and columns</option>
        </SelectField>
        {props.splitMode === "height" ? (
          <InputField
            label="Part height"
            onChange={props.setSplitHeight}
            value={props.splitHeight}
          />
        ) : (
          <div className="grid gap-3 sm:grid-cols-2">
            <InputField label="Rows" onChange={props.setSplitRows} value={props.splitRows} />
            <InputField
              label="Columns"
              onChange={props.setSplitColumns}
              value={props.splitColumns}
            />
          </div>
        )}
      </>
    );
  }

  if (props.page.kind === "transform") {
    return (
      <>
        <SelectField
          label="Rotation"
          onChange={(value) => props.setRotation(Number(value) as TransformOptions["rotation"])}
          value={String(props.rotation)}
        >
          {[0, 90, 180, 270].map((value) => (
            <option key={value} value={value}>
              {value} degrees
            </option>
          ))}
        </SelectField>
        <CheckboxField
          checked={props.flipHorizontal}
          label="Flip horizontally"
          onChange={props.setFlipHorizontal}
        />
        <CheckboxField
          checked={props.flipVertical}
          label="Flip vertically"
          onChange={props.setFlipVertical}
        />
      </>
    );
  }

  if (props.page.kind === "favicon") {
    return (
      <InlineHint icon="image">Exports 16, 32, 48, 180, 192, and 512 px PNG icons.</InlineHint>
    );
  }

  if (props.page.kind === "palette") {
    return (
      <InlineHint icon="crop">
        Extracts the strongest local HEX swatches into a text file.
      </InlineHint>
    );
  }

  return (
    <InlineHint icon="image">Dimensions are preserved unless this tool says otherwise.</InlineHint>
  );
}

export function FormatControls({
  fixedOutputFormat,
  outputFormat,
  outputFormatLabel = "Output format",
  quality,
  qualityLabel = `Quality ${Math.round(quality * 100)}%`,
  setOutputFormat,
  setQuality,
  showQuality,
}: {
  fixedOutputFormat?: BrowserImageFormat;
  outputFormat: BrowserImageFormat;
  outputFormatLabel?: string;
  quality: number;
  qualityLabel?: string;
  setOutputFormat: (value: BrowserImageFormat) => void;
  setQuality: (value: number) => void;
  showQuality: boolean;
}) {
  return (
    <>
      <SelectField
        disabled={Boolean(fixedOutputFormat)}
        label={outputFormatLabel}
        onChange={(value) => setOutputFormat(value as BrowserImageFormat)}
        value={outputFormat}
      >
        {FORMAT_OPTIONS.map((format) => (
          <option key={format} value={format}>
            {BROWSER_IMAGE_FORMAT_LABELS[format]}
          </option>
        ))}
      </SelectField>
      {showQuality ? (
        <label className="grid gap-2 text-sm">
          <span className="font-medium text-foreground">{qualityLabel}</span>
          <input
            className="accent-primary"
            max="1"
            min="0.35"
            onChange={(event) => setQuality(Number(event.currentTarget.value))}
            step="0.01"
            type="range"
            value={quality}
          />
        </label>
      ) : null}
    </>
  );
}

function InputField({
  label,
  onChange,
  placeholder,
  value,
}: {
  label: string;
  onChange: (value: string) => void;
  placeholder?: string;
  value: string;
}) {
  return (
    <label className="grid min-w-0 gap-2 text-sm">
      <span className="font-medium text-foreground">{label}</span>
      <input
        className={`${FOCUS_RING} h-11 min-w-0 w-full rounded-xl border border-input bg-background px-4 text-sm text-foreground`}
        min="1"
        onChange={(event) => onChange(event.currentTarget.value)}
        placeholder={placeholder}
        type="number"
        value={value}
      />
    </label>
  );
}

export function SelectField({
  ariaLabel,
  children,
  disabled,
  label,
  onChange,
  value,
}: {
  ariaLabel?: string;
  children: ReactNode;
  disabled?: boolean;
  label: string;
  onChange: (value: string) => void;
  value: string;
}) {
  return (
    <label className="grid min-w-0 gap-2 text-sm">
      <span className="font-medium text-foreground">{label}</span>
      <select
        aria-label={ariaLabel}
        className={`${FOCUS_RING} h-11 min-w-0 w-full rounded-xl border border-input bg-background px-4 text-sm text-foreground disabled:opacity-60`}
        disabled={disabled}
        onChange={(event) => onChange(event.currentTarget.value)}
        value={value}
      >
        {children}
      </select>
    </label>
  );
}

function CheckboxField({
  checked,
  label,
  onChange,
}: {
  checked: boolean;
  label: string;
  onChange: (value: boolean) => void;
}) {
  return (
    <label className="flex items-center gap-3 rounded-xl border border-border bg-background/60 px-3 py-2 text-sm">
      <input
        checked={checked}
        className="h-4 w-4 accent-primary"
        onChange={(event) => onChange(event.currentTarget.checked)}
        type="checkbox"
      />
      <span className="font-medium text-foreground">{label}</span>
    </label>
  );
}

function InlineHint({ children, icon }: { children: ReactNode; icon: "crop" | "image" }) {
  const Icon = icon === "crop" ? CropIcon : ImageSquareIcon;
  return (
    <div className="flex gap-2 rounded-xl border border-border bg-background/60 px-3 py-2 text-muted-foreground text-xs leading-5">
      <Icon className="mt-0.5 h-4 w-4 shrink-0" />
      <span>{children}</span>
    </div>
  );
}
