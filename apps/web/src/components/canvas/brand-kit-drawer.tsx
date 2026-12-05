import type { BrandBrief } from "@repo/shared";
import { useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";
import { BrandBriefForm } from "@/components/brand-kit/brand-brief-form";
import { Button } from "@/components/ui/button";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetFooter,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import { useUpdateBrandKit } from "@/hooks/use-brand-brief";
import { prepareBrandKitContent } from "@/pages/brand-kits/model";
import { PendingActionLabel } from "./pending-action-label";

interface BrandKitDrawerProps {
  brief: BrandBrief;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

export function BrandKitDrawer({ brief, open, onOpenChange }: BrandKitDrawerProps) {
  const { t } = useTranslation("brandKits");
  const updateBrandKit = useUpdateBrandKit();
  const [draft, setDraft] = useState(brief);
  const wasOpen = useRef(false);

  useEffect(() => {
    if (open && !wasOpen.current) setDraft(brief);
    wasOpen.current = open;
  }, [brief, open]);

  const handleSave = async () => {
    if (!brief.brandKitId) return;
    const content = prepareBrandKitContent(draft);
    if (!content) {
      toast.error(t("editor.invalid"));
      return;
    }

    try {
      await updateBrandKit.mutateAsync({ brandKitId: brief.brandKitId, content });
      onOpenChange(false);
    } catch {
      toast.error(t("editor.saveFailed"));
    }
  };

  return (
    <Sheet
      open={open}
      onOpenChange={(nextOpen) => {
        if (!updateBrandKit.isPending) onOpenChange(nextOpen);
      }}
    >
      <SheetContent
        overlayClassName="z-340"
        className="z-350 flex w-full flex-col gap-0 overflow-hidden p-0 sm:max-w-[620px]"
      >
        <SheetHeader className="shrink-0 border-b border-border/70 px-6 py-5 pr-14">
          <SheetTitle>{t("editor.editTitle", { name: brief.identity.name })}</SheetTitle>
          <SheetDescription>{t("editor.editDescription")}</SheetDescription>
        </SheetHeader>

        <div className="min-h-0 flex-1 overflow-y-auto px-6 py-5">
          <BrandBriefForm brief={draft} layout="stack" onChange={setDraft} />
        </div>

        <SheetFooter className="shrink-0 gap-2 border-t border-border/70 bg-popover px-6 py-4">
          <Button
            type="button"
            variant="outline"
            disabled={updateBrandKit.isPending}
            onClick={() => onOpenChange(false)}
          >
            {t("editor.cancel")}
          </Button>
          <Button
            type="button"
            aria-busy={updateBrandKit.isPending}
            disabled={updateBrandKit.isPending}
            onClick={() => void handleSave()}
          >
            <PendingActionLabel
              pending={updateBrandKit.isPending}
              label={t("editor.save")}
              pendingLabel={t("editor.saving")}
              withOrbit
            />
          </Button>
        </SheetFooter>
      </SheetContent>
    </Sheet>
  );
}
