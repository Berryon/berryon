import type { Icon, IconProps } from "@phosphor-icons/react";
import {
  ArrowLeft as ArrowLeftIcon,
  ArrowsOutCardinal as ArrowsOutCardinalIcon,
  ArrowsOut as ArrowsOutIcon,
  ArrowUp as ArrowUpIcon,
  CaretDown as CaretDownIcon,
  CaretRight as CaretRightIcon,
  Check as CheckIcon,
  Coins as CoinsIcon,
  Copy as CopyIcon,
  Crop as CropIcon,
  DotsThree as DotsThreeIcon,
  DownloadSimple as DownloadSimpleIcon,
  FilmStrip as FilmStripIcon,
  FloppyDisk as FloppyDiskIcon,
  Image as ImageIcon,
  MagnifyingGlass as MagnifyingGlassIcon,
  Microphone as MicrophoneIcon,
  PencilSimple as PencilSimpleIcon,
  Playlist as PlaylistIcon,
  Plus as PlusIcon,
  SelectionPlus as SelectionPlusIcon,
  SpeakerHigh as SpeakerHighIcon,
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
  playlist: spec(PlaylistIcon),
  "node-text": spec(TextTIcon),
  "node-image": spec(ImageIcon),
  "node-video": spec(VideoCameraIcon),
  "node-audio": spec(WaveformIcon),
  "output-audio": spec(SpeakerHighIcon),
  "audio-node": spec(WaveformIcon),
  timeline: spec(FilmStripIcon),
  upload: spec(UploadSimpleIcon),
  "image-title": spec(ImageIcon),
  "image-placeholder": spec(ImageIcon),
  "connection-plus-left": spec(PlusIcon),
  "connection-plus-right": spec(PlusIcon),
  "node-upload": spec(UploadSimpleIcon),
  "composer-add-reference": spec(PlusIcon),
  voiceover: spec(MicrophoneIcon),
  "run-credits": spec(CoinsIcon),
  "run-submit": spec(ArrowUpIcon),
  "arrow-up": spec(ArrowUpIcon),
  "chevron-down": spec(CaretDownIcon),
  "chevron-right": spec(CaretRightIcon),
  "mention-folder-back": spec(ArrowLeftIcon),
  "shortcut-close": spec(XIcon),
  "text-back": spec(ArrowLeftIcon),
  "toolbar-crop": spec(CropIcon),
  "toolbar-edit": spec(PencilSimpleIcon),
  "toolbar-more": spec(DotsThreeIcon),
  "toolbar-save": spec(FloppyDiskIcon),
  "toolbar-download": spec(DownloadSimpleIcon),
  "toolbar-expand": spec(ArrowsOutIcon),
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

export const FLOW_ICON_NAMES = Object.keys(icons) as FlowIconName[];

export function FlowIcon({ name, ...props }: { name: FlowIconName } & IconProps) {
  const { icon: Glyph, weight } = icons[name];
  return <Glyph weight={weight} aria-hidden="true" focusable="false" {...props} />;
}
