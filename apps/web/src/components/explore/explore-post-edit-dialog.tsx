import { CheckIcon } from "@phosphor-icons/react";
import type {
  ExplorePromptVisibility,
  ExploreReferencesVisibility,
  ExploreWorkSummary,
} from "@repo/shared";
import { type FormEvent, useEffect, useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";
import { BerryonLoader } from "@/components/common/berryon-loader";
import { MediaThumbnail } from "@/components/common/media-thumbnail";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { useExploreWorkDetail, useUpdateExploreWork } from "@/hooks/use-explore";
import { cn } from "@/lib/utils";
import { parseExploreTags } from "./explore-media-selection";

interface ExplorePostEditDialogProps {
  work: ExploreWorkSummary | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

interface EditDraft {
  title: string;
  description: string;
  category: string;
  tagsInput: string;
  promptVisibility: ExplorePromptVisibility;
  referencesVisibility: ExploreReferencesVisibility;
  remixAllowed: boolean;
  coverAssetId: string | null;
}

const EMPTY_DRAFT: EditDraft = {
  title: "",
  description: "",
  category: "",
  tagsInput: "",
  promptVisibility: "public",
  referencesVisibility: "hidden",
  remixAllowed: true,
  coverAssetId: null,
};

function VisibilityControl<TValue extends ExplorePromptVisibility | ExploreReferencesVisibility>({
  label,
  value,
  onChange,
}: {
  label: string;
  value: TValue;
  onChange: (value: TValue) => void;
}) {
  const { t } = useTranslation("projects");
  const options = [
    { value: "public", label: t("profile.edit.visibility.public") },
    { value: "hidden", label: t("profile.edit.visibility.hidden") },
  ] as const;

  return (
    <div className="space-y-2">
      <Label className="text-xs text-muted-foreground">{label}</Label>
      <div className="grid grid-cols-2 gap-1 rounded-lg border border-border bg-card/70 p-1">
        {options.map((option) => (
          <button
            key={option.value}
            type="button"
            aria-pressed={value === option.value}
            onClick={() => onChange(option.value as TValue)}
            className={cn(
              "inline-flex h-8 items-center justify-center gap-1 rounded-md text-xs font-medium transition-colors focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-ring",
              value === option.value
                ? "bg-primary text-primary-foreground"
                : "text-muted-foreground hover:bg-accent hover:text-foreground",
            )}
          >
            {value === option.value ? <CheckIcon className="h-3.5 w-3.5" /> : null}
            {option.label}
          </button>
        ))}
      </div>
    </div>
  );
}

export function ExplorePostEditDialog({ work, open, onOpenChange }: ExplorePostEditDialogProps) {
  const { t } = useTranslation("projects");
  const [draft, setDraft] = useState<EditDraft>(EMPTY_DRAFT);
  const detailParams = useMemo(
    () => ({ workId: open && work ? work.id : undefined }),
    [open, work],
  );
  const { data, isPending, isError } = useExploreWorkDetail(detailParams);
  const updateWork = useUpdateExploreWork();
  const detailWork = data?.work;
  const assets = detailWork?.assets ?? [];
  const canSave = Boolean(detailWork && draft.title.trim());

  useEffect(() => {
    if (!open || !detailWork) {
      return;
    }

    setDraft({
      title: detailWork.title,
      description: detailWork.description ?? "",
      category: detailWork.category ?? "",
      tagsInput: detailWork.tags.join(", "),
      promptVisibility: detailWork.promptVisibility,
      referencesVisibility: detailWork.referencesVisibility,
      remixAllowed: detailWork.remixAllowed,
      coverAssetId: detailWork.coverAssetId ?? detailWork.assets[0]?.id ?? null,
    });
  }, [open, detailWork]);

  const updateDraft = <TKey extends keyof EditDraft>(key: TKey, value: EditDraft[TKey]) => {
    setDraft((current) => ({ ...current, [key]: value }));
  };

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!detailWork || !canSave) {
      return;
    }

    const coverAssetId = assets.some((asset) => asset.id === draft.coverAssetId)
      ? draft.coverAssetId
      : null;

    try {
      await updateWork.mutateAsync({
        workId: detailWork.id,
        title: draft.title.trim(),
        description: draft.description.trim() || null,
        category: draft.category.trim() || null,
        tags: parseExploreTags(draft.tagsInput),
        promptVisibility: draft.promptVisibility,
        referencesVisibility: draft.referencesVisibility,
        remixAllowed: draft.remixAllowed,
        coverAssetId,
      });
      toast.success(t("profile.edit.toast.saved"));
      onOpenChange(false);
    } catch {
      toast.error(t("profile.edit.toast.failed"));
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90vh] max-w-3xl overflow-y-auto">
        <DialogHeader>
          <DialogTitle>{t("profile.edit.title")}</DialogTitle>
          <DialogDescription>{t("profile.edit.description")}</DialogDescription>
        </DialogHeader>

        {isPending ? (
          <div className="flex min-h-48 items-center justify-center text-sm text-muted-foreground">
            <BerryonLoader size="region" label={t("profile.edit.loading")} />
          </div>
        ) : null}

        {isError || (!isPending && !detailWork) ? (
          <div className="rounded-lg border border-border bg-card/70 p-4 text-sm text-muted-foreground">
            {t("profile.edit.loadFailed")}
          </div>
        ) : null}

        {detailWork ? (
          <form className="space-y-4" onSubmit={handleSubmit}>
            <div className="space-y-2">
              <Label htmlFor="explore-edit-title">{t("profile.edit.fields.title")}</Label>
              <Input
                id="explore-edit-title"
                value={draft.title}
                onChange={(event) => updateDraft("title", event.target.value)}
                placeholder={t("profile.edit.placeholders.title")}
                maxLength={120}
                className="bg-background"
              />
            </div>

            <div className="space-y-2">
              <Label htmlFor="explore-edit-description">
                {t("profile.edit.fields.description")}
              </Label>
              <Textarea
                id="explore-edit-description"
                value={draft.description}
                onChange={(event) => updateDraft("description", event.target.value)}
                placeholder={t("profile.edit.placeholders.description")}
                maxLength={500}
                className="min-h-24 bg-background"
              />
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-2">
                <Label htmlFor="explore-edit-category">{t("profile.edit.fields.category")}</Label>
                <Input
                  id="explore-edit-category"
                  value={draft.category}
                  onChange={(event) => updateDraft("category", event.target.value)}
                  placeholder={t("profile.edit.placeholders.category")}
                  maxLength={80}
                  className="bg-background"
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="explore-edit-tags">{t("profile.edit.fields.tags")}</Label>
                <Input
                  id="explore-edit-tags"
                  value={draft.tagsInput}
                  onChange={(event) => updateDraft("tagsInput", event.target.value)}
                  placeholder={t("profile.edit.placeholders.tags")}
                  className="bg-background"
                />
              </div>
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              <VisibilityControl
                label={t("profile.edit.fields.promptVisibility")}
                value={draft.promptVisibility}
                onChange={(value) => updateDraft("promptVisibility", value)}
              />
              <VisibilityControl
                label={t("profile.edit.fields.referencesVisibility")}
                value={draft.referencesVisibility}
                onChange={(value) => updateDraft("referencesVisibility", value)}
              />
            </div>

            <button
              type="button"
              role="switch"
              aria-checked={draft.remixAllowed}
              onClick={() => updateDraft("remixAllowed", !draft.remixAllowed)}
              className="flex w-full items-center justify-between gap-4 rounded-lg border border-border bg-card/70 px-3 py-3 text-left transition-colors hover:bg-accent/70 focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-ring"
            >
              <span>
                <span className="block text-sm font-medium text-foreground">
                  {t("profile.edit.fields.remixAllowed")}
                </span>
                <span className="mt-1 block text-xs leading-5 text-muted-foreground">
                  {t("profile.edit.remixAllowedDescription")}
                </span>
              </span>
              <span
                className={cn(
                  "relative h-6 w-10 shrink-0 rounded-full border transition-colors",
                  draft.remixAllowed ? "border-primary bg-primary" : "border-border bg-muted",
                )}
                aria-hidden="true"
              >
                <span
                  className={cn(
                    "absolute top-1/2 h-4 w-4 -translate-y-1/2 rounded-full bg-background transition-transform",
                    draft.remixAllowed ? "translate-x-[18px]" : "translate-x-1",
                  )}
                />
              </span>
            </button>

            <div className="space-y-2">
              <Label>{t("profile.edit.fields.cover")}</Label>
              <div className="grid grid-cols-3 gap-2 sm:grid-cols-4">
                {assets.map((asset, index) => (
                  <button
                    key={asset.id}
                    type="button"
                    aria-label={t("profile.edit.actions.selectCover", { index: index + 1 })}
                    aria-pressed={draft.coverAssetId === asset.id}
                    onClick={() => updateDraft("coverAssetId", asset.id)}
                    className={cn(
                      "group overflow-hidden rounded-lg border bg-muted/30 text-left transition-colors focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-ring",
                      draft.coverAssetId === asset.id ? "border-primary" : "border-border",
                    )}
                  >
                    <div className="aspect-square">
                      <MediaThumbnail
                        src={asset.url}
                        mediaType={asset.mediaType}
                        imagePreset="thumb"
                        videoPreset="thumb"
                        alt=""
                        className="h-full w-full object-cover"
                        loading="lazy"
                        decoding="async"
                      />
                    </div>
                    <div className="flex h-8 items-center justify-center px-2 text-[11px] text-muted-foreground">
                      {draft.coverAssetId === asset.id ? t("profile.edit.coverSelected") : null}
                    </div>
                  </button>
                ))}
              </div>
            </div>

            <DialogFooter>
              <Button type="button" variant="ghost" onClick={() => onOpenChange(false)}>
                {t("profile.edit.actions.cancel")}
              </Button>
              <Button type="submit" disabled={!canSave || updateWork.isPending}>
                {updateWork.isPending ? (
                  <BerryonLoader size="inline" />
                ) : (
                  <CheckIcon aria-hidden="true" className="size-4" />
                )}
                {t("profile.edit.actions.save")}
              </Button>
            </DialogFooter>
          </form>
        ) : null}
      </DialogContent>
    </Dialog>
  );
}
