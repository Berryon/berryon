import type { MarketingLocale } from "../../lib/i18n";
import type { MarketingToolReferenceUploadCopy } from "./MarketingToolReferenceUpload";
import { MarketingVideoReferenceSlots } from "./MarketingVideoReferenceSlots";
import type { PrivateAvatarConfig, PrivateAvatarMode } from "./marketing-video-private-avatar";
import type { ReferenceSlot } from "./marketing-video-reference-upload";

type ModeToggleProps = {
  config: Pick<PrivateAvatarConfig, "photosModeLabel" | "presetsModeLabel">;
  disabled: boolean;
  mode: PrivateAvatarMode;
  onModeChange: (mode: PrivateAvatarMode) => void;
};

/** Primary "use your own photos" / secondary "no photos" switch. */
export function MarketingVideoPrivateAvatarModeToggle({
  config,
  disabled,
  mode,
  onModeChange,
}: ModeToggleProps) {
  const options: ReadonlyArray<{ id: PrivateAvatarMode; label: string }> = [
    { id: "photos", label: config.photosModeLabel },
    { id: "presets", label: config.presetsModeLabel },
  ];
  return (
    <div
      className="mt-4 grid grid-cols-2 gap-1 rounded-full border border-border bg-muted/40 p-1 text-sm"
      data-testid="marketing-video-private-avatar-mode"
    >
      {options.map((option) => (
        <button
          aria-pressed={mode === option.id}
          className={
            mode === option.id
              ? "rounded-full bg-primary px-3 py-1.5 font-medium text-primary-foreground"
              : "rounded-full px-3 py-1.5 text-muted-foreground hover:bg-background/60"
          }
          data-testid={`private-avatar-${option.id}-mode`}
          disabled={disabled}
          key={option.id}
          onClick={() => onModeChange(option.id)}
          type="button"
        >
          {option.label}
        </button>
      ))}
    </div>
  );
}

type UploadsProps = {
  config: PrivateAvatarConfig;
  consent: boolean;
  disabled: boolean;
  locale: MarketingLocale;
  onConsentChange: (checked: boolean) => void;
  onFileChange: (index: number, file: File | null) => void;
  onInsertMention?: (token: string) => void;
  onRemoveSlot: (index: number) => void;
  referenceCopy: MarketingToolReferenceUploadCopy;
  removeAriaLabel: string;
  reviewing: boolean;
  slotCount: number;
  slots: readonly ReferenceSlot[];
  slug: string;
};

/** Photo-upload surface for the private-avatar mode: slots, consent gate and review status. */
export function MarketingVideoPrivateAvatarUploads({
  config,
  consent,
  disabled,
  locale,
  onConsentChange,
  onFileChange,
  onInsertMention,
  onRemoveSlot,
  referenceCopy,
  removeAriaLabel,
  reviewing,
  slotCount,
  slots,
  slug,
}: UploadsProps) {
  return (
    <>
      {slotCount > 0 ? (
        <MarketingVideoReferenceSlots
          copy={{ ...referenceCopy, body: config.body, title: config.title }}
          disabled={disabled}
          locale={locale}
          onFileChange={onFileChange}
          onInsertMention={onInsertMention}
          onRemove={onRemoveSlot}
          removeAriaLabel={removeAriaLabel}
          slotCount={slotCount}
          slots={slots}
          slug={slug}
        />
      ) : null}
      <label
        className="mt-4 flex items-start gap-3 rounded-xl border border-border bg-background/60 px-3 py-3 text-sm"
        htmlFor={`${slug}-private-avatar-consent`}
      >
        <input
          checked={consent}
          className="mt-0.5 h-4 w-4 shrink-0 accent-primary"
          disabled={disabled}
          id={`${slug}-private-avatar-consent`}
          onChange={(event) => onConsentChange(event.currentTarget.checked)}
          required
          type="checkbox"
        />
        <span className="text-muted-foreground leading-6">{config.consentLabel}</span>
      </label>
      <p className="mt-2 text-muted-foreground text-xs leading-5">{config.photosNote}</p>
      {reviewing ? (
        <p
          aria-live="polite"
          className="mt-2 text-muted-foreground text-sm leading-6"
          data-testid="private-avatar-review-status"
          role="status"
        >
          {config.reviewingNote}
        </p>
      ) : null}
    </>
  );
}
