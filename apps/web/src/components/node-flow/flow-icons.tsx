import type { Icon, IconProps } from "@phosphor-icons/react";
import {
  ArrowLeft as ArrowLeftIcon,
  ArrowsOutCardinal as ArrowsOutCardinalIcon,
  ArrowsOut as ArrowsOutIcon,
  ArrowsOutSimple as ArrowsOutSimpleIcon,
  ArrowUp as ArrowUpIcon,
  CaretDown as CaretDownIcon,
  CaretRight as CaretRightIcon,
  Check as CheckIcon,
  ClockCounterClockwise as ClockCounterClockwiseIcon,
  Coins as CoinsIcon,
  Copy as CopyIcon,
  Crop as CropIcon,
  CursorClick as CursorClickIcon,
  DotsThree as DotsThreeIcon,
  DownloadSimple as DownloadSimpleIcon,
  Eye as EyeIcon,
  FilmStrip as FilmStripIcon,
  FloppyDisk as FloppyDiskIcon,
  GridFour as GridFourIcon,
  Image as ImageIcon,
  Images as ImagesIcon,
  Keyboard as KeyboardIcon,
  MagnifyingGlass as MagnifyingGlassIcon,
  MapTrifold as MapTrifoldIcon,
  Microphone as MicrophoneIcon,
  MouseSimple as MouseSimpleIcon,
  PencilSimple as PencilSimpleIcon,
  Plus as PlusIcon,
  Question as QuestionIcon,
  Scissors as ScissorsIcon,
  SelectionPlus as SelectionPlusIcon,
  ShareNetwork as ShareNetworkIcon,
  Sparkle as SparkleIcon,
  SpeakerHigh as SpeakerHighIcon,
  SquaresFour as SquaresFourIcon,
  Stack as StackIcon,
  Star as StarIcon,
  TextT as TextTIcon,
  UploadSimple as UploadSimpleIcon,
  VideoCamera as VideoCameraIcon,
  Waveform as WaveformIcon,
  X as XIcon,
} from "@phosphor-icons/react";

type FlowIconWeight = NonNullable<IconProps["weight"]>;

interface FlowIconSpec {
  icon: Icon;
  weight: FlowIconWeight;
}

const spec = (icon: Icon, weight: FlowIconWeight = "regular"): FlowIconSpec => ({
  icon,
  weight,
});

/**
 * Berryon's own icon set for the Flow editor. Names stay semantic so the canvas code does not
 * depend on a particular glyph library; the glyphs themselves come from Phosphor, which is the
 * shared icon system for the rest of the app.
 */
const icons = {
  add: spec(PlusIcon),
  "node-search": spec(MagnifyingGlassIcon),
  "asset-library": spec(ImagesIcon),
  templates: spec(SquaresFourIcon),
  history: spec(ClockCounterClockwiseIcon),
  "minimap-idle": spec(MapTrifoldIcon),
  "minimap-hover": spec(MapTrifoldIcon, "fill"),
  "edge-visibility": spec(EyeIcon),
  "snap-grid-idle": spec(GridFourIcon),
  "snap-grid-active": spec(GridFourIcon, "fill"),
  "viewport-reset-idle": spec(ArrowsOutSimpleIcon),
  "viewport-reset-hover": spec(ArrowsOutSimpleIcon, "bold"),
  help: spec(QuestionIcon),
  "empty-doubleclick": spec(CursorClickIcon),
  "empty-template": spec(SquaresFourIcon),
  "flow-agent": spec(SparkleIcon),
  credits: spec(CoinsIcon),
  share: spec(ShareNetworkIcon),
  "canvas-switch": spec(CaretDownIcon),
  "node-text": spec(TextTIcon),
  "node-image": spec(ImageIcon),
  "node-video": spec(VideoCameraIcon),
  "node-audio": spec(WaveformIcon),
  "output-audio": spec(SpeakerHighIcon),
  "audio-node": spec(WaveformIcon),
  timeline: spec(FilmStripIcon),
  upload: spec(UploadSimpleIcon),
  "image-title": spec(TextTIcon),
  "image-placeholder": spec(ImageIcon),
  "connection-plus-left": spec(PlusIcon),
  "connection-plus-right": spec(PlusIcon),
  "node-upload": spec(UploadSimpleIcon),
  "composer-add-reference": spec(PlusIcon),
  "voice-input": spec(MicrophoneIcon),
  "run-credits": spec(CoinsIcon),
  "run-submit": spec(ArrowUpIcon),
  "arrow-up": spec(ArrowUpIcon),
  "chevron-down": spec(CaretDownIcon),
  "chevron-right": spec(CaretRightIcon),
  "mention-folder-back": spec(ArrowLeftIcon),
  "help-shortcuts": spec(KeyboardIcon),
  "shortcut-close": spec(XIcon),
  "shortcut-mouse": spec(MouseSimpleIcon),
  "text-back": spec(ArrowLeftIcon),
  "toolbar-crop": spec(CropIcon),
  "toolbar-edit": spec(PencilSimpleIcon),
  "toolbar-more": spec(DotsThreeIcon),
  "toolbar-save": spec(FloppyDiskIcon),
  "toolbar-download": spec(DownloadSimpleIcon),
  "toolbar-expand": spec(ArrowsOutIcon),
  "edge-scissors": spec(ScissorsIcon),
  "selection-layout": spec(ArrowsOutCardinalIcon),
  "selection-stack": spec(StackIcon),
  "selection-group": spec(SelectionPlusIcon),
  "selection-save": spec(FloppyDiskIcon),
  "preview-back": spec(ArrowLeftIcon),
  "preview-apply": spec(CheckIcon),
  "preview-download": spec(DownloadSimpleIcon),
  "results-chevron": spec(CaretDownIcon),
  "results-copy": spec(CopyIcon),
  "results-save": spec(StarIcon),
  "results-download": spec(DownloadSimpleIcon),
} satisfies Record<string, FlowIconSpec>;

export type FlowIconName = keyof typeof icons;

/** Every icon name the Flow editor can render (regression-checked by flow-icons.test.tsx). */
export const FLOW_ICON_NAMES = Object.keys(icons) as FlowIconName[];

export function FlowIcon({ name, ...props }: { name: FlowIconName } & IconProps) {
  const { icon: Glyph, weight } = icons[name];
  return <Glyph weight={weight} aria-hidden="true" focusable="false" {...props} />;
}
