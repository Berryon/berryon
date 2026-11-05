import { XIcon } from "@phosphor-icons/react";
import { Button } from "@/components/ui/button";
import type { MarketingToolReferenceUploadCopy } from "./MarketingToolReferenceUpload";
import { MarketingToolReferenceUpload } from "./MarketingToolReferenceUpload";
import {
  createReferenceSlot,
  REFERENCE_SLOT_KEYS,
  type ReferenceSlot,
} from "./marketing-video-reference-upload";

type Props = {
  copy: MarketingToolReferenceUploadCopy;
  disabled: boolean;
  onFileChange: (index: number, file: File | null) => void;
  onRemove: (index: number) => void;
  removeAriaLabel: string;
  slotCount: number;
  slots: readonly ReferenceSlot[];
  slug: string;
};

/** Upload slots shared by the plain reference path and the private-avatar photo path. */
export function MarketingVideoReferenceSlots({
  copy,
  disabled,
  onFileChange,
  onRemove,
  removeAriaLabel,
  slotCount,
  slots,
  slug,
}: Props) {
  return (
    <div className="mt-5 grid min-w-0 gap-4" data-testid="marketing-video-reference-uploads">
      {REFERENCE_SLOT_KEYS.slice(0, slotCount).map((slotKey, index) => {
        const slot = slots[index] ?? createReferenceSlot();
        return (
          <div className="grid min-w-0 gap-1" key={slotKey}>
            <MarketingToolReferenceUpload
              copy={{
                ...copy,
                title: slotCount > 1 ? `${copy.title} · ${index + 1}/${slotCount}` : copy.title,
              }}
              error={slot.error}
              fileName={slot.fileName}
              inputId={`${slug}-reference-image-${index}`}
              onFileChange={(file) => onFileChange(index, file)}
              previewUrl={slot.previewUrl}
            />
            {slot.fileName || slot.url ? (
              <Button
                aria-label={removeAriaLabel}
                className="justify-self-end"
                disabled={disabled}
                onClick={() => onRemove(index)}
                size="icon"
                type="button"
                variant="ghost"
              >
                <XIcon />
              </Button>
            ) : null}
          </div>
        );
      })}
    </div>
  );
}
