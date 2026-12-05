import { publicMediaUiCopy } from "@/components/public/public-media-copy";
import {
  type PublicReferenceImageItem,
  PublicReferenceMediaDock,
} from "@/components/public/public-reference-media-dock";
import type { MarketingLocale } from "../../lib/i18n";
import type { MarketingToolReferenceUploadCopy } from "./MarketingToolReferenceUpload";
import {
  createReferenceSlot,
  REFERENCE_SLOT_KEYS,
  type ReferenceSlot,
} from "./marketing-video-reference-upload";

type Props = {
  copy: MarketingToolReferenceUploadCopy;
  disabled: boolean;
  locale: MarketingLocale;
  onFileChange: (index: number, file: File | null) => void;
  onInsertMention?: (token: string) => void;
  onRemove: (index: number) => void;
  removeAriaLabel: string;
  slotCount: number;
  slots: readonly ReferenceSlot[];
  slug: string;
};

/** Upload dock shared by the plain reference path and the private-avatar photo path. */
export function MarketingVideoReferenceSlots({
  copy,
  disabled,
  locale,
  onFileChange,
  onInsertMention,
  onRemove,
  removeAriaLabel,
  slotCount,
  slots,
  slug,
}: Props) {
  const mediaCopy = { ...publicMediaUiCopy[locale], remove: removeAriaLabel };
  const normalizedSlots = REFERENCE_SLOT_KEYS.slice(0, slotCount).map((slotKey, index) => ({
    index,
    key: slotKey,
    slot: slots[index] ?? createReferenceSlot(),
  }));

  const filledEntries = normalizedSlots.filter(({ slot }) =>
    Boolean(slot.previewUrl || slot.url || slot.uploading || slot.fileName),
  );
  const firstError = normalizedSlots.find(({ slot }) => Boolean(slot.error))?.slot.error ?? null;

  const images: PublicReferenceImageItem[] = filledEntries.map(
    ({ index, key, slot }, position) => ({
      badge: slotCount > 1 ? `${position + 1}/${slotCount}` : undefined,
      error: slot.error,
      id: `${key}-${index}`,
      mentionToken: `@image${position + 1}`,
      name: slot.fileName,
      previewUrl: slot.previewUrl ?? slot.url,
      uploading: slot.uploading,
    }),
  );

  function handleAddImages(files: readonly File[]) {
    const emptyIndices = normalizedSlots
      .filter(({ slot }) => !slot.previewUrl && !slot.url && !slot.uploading && !slot.fileName)
      .map(({ index }) => index);
    for (const [offset, file] of files.entries()) {
      const targetIndex = emptyIndices[offset];
      if (targetIndex === undefined) break;
      onFileChange(targetIndex, file);
    }
  }

  function handleRemoveImage(_id: string, position: number) {
    const entry = filledEntries[position];
    if (entry) onRemove(entry.index);
  }

  return (
    <PublicReferenceMediaDock
      copy={mediaCopy}
      description={copy.body}
      disabled={disabled}
      error={firstError}
      images={images}
      inputIdPrefix={`${slug}-reference`}
      maxImages={slotCount}
      onAddImages={handleAddImages}
      onInsertMention={onInsertMention}
      onRemoveImage={handleRemoveImage}
      testId="marketing-video-reference-uploads"
      title={copy.title}
    />
  );
}
