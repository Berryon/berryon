import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { useCreatePromptAsset } from "@/hooks/use-assets";
import { useState } from "react";
import { useTranslation } from "react-i18next";

interface PromptEditorDialogProps {
  open: boolean;
  onClose: () => void;
}

export function PromptEditorDialog({ open, onClose }: PromptEditorDialogProps) {
  const { t } = useTranslation("assets");
  const [title, setTitle] = useState("");
  const [content, setContent] = useState("");
  const createPrompt = useCreatePromptAsset();

  const canSave = title.trim().length > 0 && content.trim().length > 0;

  const handleSave = () => {
    if (!canSave) return;
    createPrompt.mutate(
      { title: title.trim(), content: content.trim() },
      {
        onSuccess: () => {
          setTitle("");
          setContent("");
          onClose();
        },
      },
    );
  };

  const handleClose = () => {
    setTitle("");
    setContent("");
    onClose();
  };

  return (
    <Dialog
      open={open}
      onOpenChange={(v) => {
        if (!v) handleClose();
      }}
    >
      <DialogContent className="max-w-lg" style={{ zIndex: 500 }}>
        <DialogHeader>
          <DialogTitle>{t("promptDialog.title")}</DialogTitle>
          <DialogDescription className="sr-only">{t("promptDialog.title")}</DialogDescription>
        </DialogHeader>

        <div className="flex flex-col gap-3 pt-1">
          <input
            // biome-ignore lint/a11y/noAutofocus: intentional focus when creating a prompt
            autoFocus
            className="rounded-md border border-input bg-background px-3 py-1.5 text-sm"
            placeholder={t("prompt.titlePlaceholder")}
            value={title}
            onChange={(e) => setTitle(e.target.value)}
          />
          <textarea
            className="min-h-[120px] rounded-md border border-input bg-background px-3 py-2 text-sm"
            placeholder={t("prompt.contentPlaceholder")}
            value={content}
            onChange={(e) => setContent(e.target.value)}
          />
          <div className="flex justify-end gap-2">
            <button
              type="button"
              className="rounded-md px-3 py-1.5 text-sm text-muted-foreground hover:text-foreground"
              onClick={handleClose}
            >
              {t("prompt.cancel")}
            </button>
            <button
              type="button"
              className="rounded-md bg-primary px-3 py-1.5 text-sm font-medium text-primary-foreground hover:bg-primary/90 disabled:opacity-50"
              onClick={handleSave}
              disabled={!canSave || createPrompt.isPending}
            >
              {t("prompt.save")}
            </button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
