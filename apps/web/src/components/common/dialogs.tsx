import type React from "react";
import { createContext, useCallback, useContext, useEffect, useRef, useState } from "react";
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
import { isComposingKey } from "@/lib/ime-keyboard";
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

type Request =
  | { kind: "confirm"; options: ConfirmOptions; resolve: (value: boolean) => void }
  | { kind: "prompt"; options: PromptOptions; resolve: (value: string | null) => void };

function cancel(request: Request) {
  if (request.kind === "confirm") request.resolve(false);
  else request.resolve(null);
}

export function DialogsProvider({ children }: { children: React.ReactNode }) {
  const { t } = useTranslation("common");
  // Retain the head until Radix finishes closing it. A second request can arrive
  // synchronously, including from the first caller's promise continuation.
  const queue = useRef<Request[]>([]);
  const returnFocus = useRef<HTMLElement | null>(null);
  const [current, setCurrent] = useState<Request | null>(null);
  const [open, setOpen] = useState(false);
  const closing = useRef<Request | null>(null);
  const disposed = useRef(false);
  useEffect(() => {
    disposed.current = false;
    return () => {
      disposed.current = true;
      for (const request of queue.current.splice(0))
        if (request !== closing.current) cancel(request);
      closing.current = null;
    };
  }, []);
  const enqueue = useCallback((request: Request) => {
    if (disposed.current) return cancel(request);
    if (queue.current.push(request) !== 1) return;
    returnFocus.current =
      (request.kind === "prompt" ? request.options.returnFocusTo : null) ??
      (document.activeElement instanceof HTMLElement ? document.activeElement : null);
    setCurrent(request);
    setOpen(true);
  }, []);
  const confirm = useCallback(
    (options: ConfirmOptions) =>
      new Promise<boolean>((resolve) => enqueue({ kind: "confirm", options, resolve })),
    [enqueue],
  );
  const prompt = useCallback(
    (options: PromptOptions) =>
      new Promise<string | null>((resolve) => enqueue({ kind: "prompt", options, resolve })),
    [enqueue],
  );
  const confirmPending = current?.kind === "confirm" ? current.options : null;
  const promptPending = current?.kind === "prompt" ? current.options : null;

  function close() {
    if (current) cancel(current);
    closing.current = current;
    setOpen(false);
  }
  function onOpenChange(next: boolean) {
    if (!next) close();
  }
  function finishExit(event: Event) {
    if (!current || closing.current !== current || current !== queue.current[0]) return;
    closing.current = null;
    queue.current.shift();
    const next = queue.current[0];
    setCurrent(next ?? null);
    if (next) {
      event.preventDefault();
      setOpen(true);
      return;
    }
    const target = promptPending?.returnFocusTo ?? returnFocus.current;
    returnFocus.current = null;
    if (target?.isConnected) {
      event.preventDefault();
      target.focus({ preventScroll: true });
    }
  }

  const confirmLabel = confirmPending?.confirmText ?? t("confirm");
  const confirmCancelLabel = confirmPending?.cancelText ?? t("cancel");

  let confirmButtonClass: string;
  if (confirmPending?.tone === "destructive") {
    confirmButtonClass = buttonVariants({ variant: "destructive" });
  } else {
    confirmButtonClass = buttonVariants({ variant: "default" });
  }

  const handleConfirmResolve = () => {
    if (current?.kind === "confirm") current.resolve(true);
    closing.current = current;
    setOpen(false);
  };
  const handlePromptSubmit = (value: string) => {
    if (current?.kind === "prompt") current.resolve(value.trim() || null);
    closing.current = current;
    setOpen(false);
  };
  return (
    <ConfirmContext.Provider value={{ confirm }}>
      <PromptContext.Provider value={{ prompt }}>
        {children}

        {/* Confirm dialog */}
        <AlertDialog open={open && confirmPending !== null} onOpenChange={onOpenChange}>
          <AlertDialogContent
            onCloseAutoFocus={finishExit}
            style={{ zIndex: 600 }}
            className="sm:max-w-md"
          >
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
                onClick={close}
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
        <Dialog open={open && promptPending !== null} onOpenChange={onOpenChange}>
          <DialogContent
            style={{ zIndex: 600 }}
            className="sm:max-w-md"
            onCloseAutoFocus={finishExit}
          >
            {promptPending !== null ? (
              <PromptForm
                pending={promptPending}
                defaultConfirmText={t("save")}
                defaultCancelText={t("cancel")}
                onSubmit={handlePromptSubmit}
                onCancel={close}
              />
            ) : null}
          </DialogContent>
        </Dialog>
      </PromptContext.Provider>
    </ConfirmContext.Provider>
  );
}

// ─── PromptForm ───────────────────────────────────────────────────────────────
// Unmounted between requests, so each prompt starts with its own draft.

interface PromptFormProps {
  pending: PromptOptions;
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
          onKeyDown={(e) => {
            if (isComposingKey(e.nativeEvent) && e.key === "Enter") e.preventDefault();
          }}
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
