import type React from "react";
import { createContext, useCallback, useContext, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import {
  AlertDialog,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { buttonVariants } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { cn } from "@/lib/utils";

// ─── Confirm ─────────────────────────────────────────────────────────────────

export interface ConfirmOptions {
  title: string;
  description?: string;
  confirmText?: string;
  cancelText?: string;
  tone?: "default" | "destructive";
}

interface ConfirmContextValue {
  confirm: (opts: ConfirmOptions) => Promise<boolean>;
}

const ConfirmContext = createContext<ConfirmContextValue | null>(null);

// ─── Prompt ──────────────────────────────────────────────────────────────────

export interface PromptOptions {
  title: string;
  returnFocusTo?: HTMLElement | null;
  description?: string;
  defaultValue?: string;
  placeholder?: string;
  confirmText?: string;
  cancelText?: string;
}

interface PromptContextValue {
  prompt: (opts: PromptOptions) => Promise<string | null>;
}

const PromptContext = createContext<PromptContextValue | null>(null);

interface PendingPrompt extends PromptOptions {
  id: string;
}

// ─── DialogsProvider ─────────────────────────────────────────────────────────

export function DialogsProvider({ children }: { children: React.ReactNode }) {
  const { t } = useTranslation("common");

  // Confirm state
  const [confirmPending, setConfirmPending] = useState<ConfirmOptions | null>(null);
  const confirmResolveRef = useRef<((value: boolean) => void) | null>(null);

  const confirm = useCallback((opts: ConfirmOptions): Promise<boolean> => {
    return new Promise<boolean>((resolve) => {
      confirmResolveRef.current = resolve;
      setConfirmPending(opts);
    });
  }, []);

  const handleConfirmResolve = () => {
    confirmResolveRef.current?.(true);
    confirmResolveRef.current = null;
    setConfirmPending(null);
  };

  const handleConfirmCancel = () => {
    confirmResolveRef.current?.(false);
    confirmResolveRef.current = null;
    setConfirmPending(null);
  };

  const handleConfirmOpenChange = (open: boolean) => {
    if (!open) {
      handleConfirmCancel();
    }
  };

  const confirmLabel = confirmPending?.confirmText ?? t("confirm");
  const confirmCancelLabel = confirmPending?.cancelText ?? t("cancel");

  let confirmButtonClass: string;
  if (confirmPending?.tone === "destructive") {
    confirmButtonClass = buttonVariants({ variant: "destructive" });
  } else {
    confirmButtonClass = buttonVariants({ variant: "default" });
  }

  // Prompt state
  const [promptPending, setPromptPending] = useState<PendingPrompt | null>(null);
  const promptReturnFocus = useRef<HTMLElement | null>(null);
  const promptResolveRef = useRef<((value: string | null) => void) | null>(null);

  const prompt = useCallback((opts: PromptOptions): Promise<string | null> => {
    return new Promise<string | null>((resolve) => {
      promptReturnFocus.current =
        opts.returnFocusTo ??
        (document.activeElement instanceof HTMLElement ? document.activeElement : null);
      promptResolveRef.current = resolve;
      setPromptPending({ ...opts, id: Math.random().toString(36).slice(2) });
    });
  }, []);

  const handlePromptSubmit = (value: string) => {
    const trimmed = value.trim();
    promptResolveRef.current?.(trimmed === "" ? null : trimmed);
    promptResolveRef.current = null;
    setPromptPending(null);
  };

  const handlePromptCancel = () => {
    promptResolveRef.current?.(null);
    promptResolveRef.current = null;
    setPromptPending(null);
  };

  const handlePromptOpenChange = (open: boolean) => {
    if (!open) {
      handlePromptCancel();
    }
  };

  return (
    <ConfirmContext.Provider value={{ confirm }}>
      <PromptContext.Provider value={{ prompt }}>
        {children}

        {/* Confirm dialog */}
        <AlertDialog open={confirmPending !== null} onOpenChange={handleConfirmOpenChange}>
          <AlertDialogContent style={{ zIndex: 600 }} className="sm:max-w-md">
            <AlertDialogHeader>
              <AlertDialogTitle>{confirmPending?.title}</AlertDialogTitle>
              {confirmPending?.description ? (
                <AlertDialogDescription>{confirmPending.description}</AlertDialogDescription>
              ) : null}
            </AlertDialogHeader>
            <AlertDialogFooter>
              <button
                type="button"
                className={cn(buttonVariants({ variant: "outline" }), "mt-2 sm:mt-0")}
                onClick={handleConfirmCancel}
              >
                {confirmCancelLabel}
              </button>
              <button type="button" className={confirmButtonClass} onClick={handleConfirmResolve}>
                {confirmLabel}
              </button>
            </AlertDialogFooter>
          </AlertDialogContent>
        </AlertDialog>

        {/* Prompt dialog */}
        <Dialog open={promptPending !== null} onOpenChange={handlePromptOpenChange}>
          <DialogContent
            style={{ zIndex: 600 }}
            className="sm:max-w-md"
            onCloseAutoFocus={(event) => {
              const target = promptReturnFocus.current;
              promptReturnFocus.current = null;
              if (target?.isConnected) {
                event.preventDefault();
                target.focus({ preventScroll: true });
              }
            }}
          >
            {promptPending !== null ? (
              <PromptForm
                key={promptPending.id}
                pending={promptPending}
                defaultConfirmText={t("save")}
                defaultCancelText={t("cancel")}
                onSubmit={handlePromptSubmit}
                onCancel={handlePromptCancel}
              />
            ) : null}
          </DialogContent>
        </Dialog>
      </PromptContext.Provider>
    </ConfirmContext.Provider>
  );
}

// ─── PromptForm ───────────────────────────────────────────────────────────────
// Separate component so that `key` on it gives each open a fresh useState.

interface PromptFormProps {
  pending: PendingPrompt;
  defaultConfirmText: string;
  defaultCancelText: string;
  onSubmit: (value: string) => void;
  onCancel: () => void;
}

function PromptForm({
  pending,
  defaultConfirmText,
  defaultCancelText,
  onSubmit,
  onCancel,
}: PromptFormProps) {
  const [value, setValue] = useState(pending.defaultValue ?? "");

  const confirmLabel = pending.confirmText ?? defaultConfirmText;
  const cancelLabel = pending.cancelText ?? defaultCancelText;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    onSubmit(value);
  };

  return (
    <form onSubmit={handleSubmit}>
      <DialogHeader>
        <DialogTitle>{pending.title}</DialogTitle>
        {pending.description ? <DialogDescription>{pending.description}</DialogDescription> : null}
      </DialogHeader>

      <div className="py-4">
        <input
          // biome-ignore lint/a11y/noAutofocus: intentional — prompt must be immediately editable
          autoFocus
          type="text"
          value={value}
          onChange={(e) => setValue(e.target.value)}
          onFocus={(e) => e.target.select()}
          placeholder={pending.placeholder}
          className="w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
        />
      </div>

      <DialogFooter>
        <button
          type="button"
          className={cn(buttonVariants({ variant: "outline" }), "mt-2 sm:mt-0")}
          onClick={onCancel}
        >
          {cancelLabel}
        </button>
        <button type="submit" className={buttonVariants({ variant: "default" })}>
          {confirmLabel}
        </button>
      </DialogFooter>
    </form>
  );
}

// ─── Hooks ────────────────────────────────────────────────────────────────────

export function useConfirm(): (opts: ConfirmOptions) => Promise<boolean> {
  const ctx = useContext(ConfirmContext);
  if (!ctx) {
    throw new Error("useConfirm must be used within DialogsProvider");
  }
  return ctx.confirm;
}

export function usePrompt(): (opts: PromptOptions) => Promise<string | null> {
  const ctx = useContext(PromptContext);
  if (!ctx) {
    throw new Error("usePrompt must be used within DialogsProvider");
  }
  return ctx.prompt;
}
