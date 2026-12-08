import {
  ArrowClockwiseIcon,
  ArrowCounterClockwiseIcon,
  ArrowLeftIcon,
  CaretDownIcon,
  CheckIcon,
  FloppyDiskIcon,
  FrameCornersIcon,
  GearSixIcon,
  KeyboardIcon,
  KeyIcon,
  LightningIcon,
  PencilSimpleIcon,
  UploadSimpleIcon,
  WarningCircleIcon,
} from "@phosphor-icons/react";
import { formatBalanceUsd } from "@repo/shared";
import { useQuery } from "@tanstack/react-query";
import { type ReactNode, useCallback, useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { Link } from "react-router";
import { preloadGenerationTurnstile } from "@/components/auth/turnstile-widget";
import { BerryOrbit } from "@/components/common/berryon-loader";
import { openSettingsModal } from "@/components/settings/settings-context";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuShortcut,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { env } from "@/env";
import { api } from "@/lib/api";
import { isComposingKey } from "@/lib/ime-keyboard";
import { ROUTES } from "@/lib/routes";
import { cn } from "@/lib/utils";
import { useAgentStore } from "@/stores/use-agent-store";
import { useCanvasRailStore } from "@/stores/use-canvas-rail-store";
import { openCanvasUploadPicker } from "./canvas-media-card";

type SaveStatus = "idle" | "saving" | "saved" | "error";

/** Below $0.50 the balance readout turns into a top-up prompt. */
const LOW_BALANCE_MICRO_USD = 500_000;

export interface CanvasProjectMenuProps {
  projectName: string;
  onRename?: (newName: string) => void;
  onSave?: () => void;
  isSaving: boolean;
  saveStatus: SaveStatus;
}

const IS_MAC = typeof navigator !== "undefined" && /Mac|iPhone|iPad/.test(navigator.platform);
const SAVE_SHORTCUT = IS_MAC ? "⌘S" : "Ctrl+S";
const UNDO_SHORTCUT = IS_MAC ? "⌘Z" : "Ctrl+Z";
const REDO_SHORTCUT = IS_MAC ? "⌘⇧Z" : "Ctrl+Shift+Z";

function SaveStatusText({
  isSaving,
  saveStatus,
  onSave,
}: Pick<CanvasProjectMenuProps, "isSaving" | "saveStatus" | "onSave">) {
  const { t } = useTranslation("canvas");
  if (saveStatus === "error" && !isSaving) {
    return (
      <button
        type="button"
        onClick={onSave}
        className="inline-flex h-7 shrink-0 items-center gap-1 rounded-full px-2 text-[11px] font-medium text-destructive transition-colors hover:bg-destructive/10"
        title={t("page.saveFailed")}
      >
        <WarningCircleIcon aria-hidden="true" className="h-3.5 w-3.5" />
        {t("topBar.retrySave")}
      </button>
    );
  }
  const isBusy = isSaving || saveStatus === "saving";
  if (!isBusy && saveStatus !== "saved") return null;
  return (
    <span
      aria-live="polite"
      className="hidden shrink-0 items-center gap-1 pr-1 text-[11px] text-muted-foreground sm:inline-flex"
    >
      {isBusy ? (
        <BerryOrbit className="size-3" />
      ) : (
        <CheckIcon aria-hidden="true" className="size-3" />
      )}
      {t(isBusy ? "topBar.saving" : "topBar.saved")}
    </span>
  );
}

function ProjectNameInput({
  name,
  onRename,
  onDone,
}: {
  name: string;
  onRename?: (newName: string) => void;
  onDone: () => void;
}) {
  const [value, setValue] = useState(name);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    inputRef.current?.focus();
    inputRef.current?.select();
  }, []);

  const submit = useCallback(() => {
    const trimmed = value.trim();
    if (trimmed && trimmed !== name) onRename?.(trimmed);
    onDone();
  }, [name, onDone, onRename, value]);

  return (
    <input
      ref={inputRef}
      type="text"
      value={value}
      onChange={(event) => setValue(event.target.value)}
      onBlur={submit}
      onKeyDown={(event) => {
        if (isComposingKey(event.nativeEvent)) return;
        if (event.key === "Enter") {
          event.preventDefault();
          submit();
        } else if (event.key === "Escape") {
          onDone();
        }
      }}
      className="h-8 w-40 min-w-0 rounded-full bg-background/0 px-2.5 text-sm font-medium text-foreground outline-hidden selection:bg-primary/30 selection:text-foreground"
      maxLength={50}
    />
  );
}

function useCurrentUser() {
  return useQuery({
    queryKey: ["user", "me"],
    queryFn: async () => {
      const response = await api.api.user.me.$get();
      const json = await response.json();
      if (!json.success) throw new Error(json.error?.message);
      return json.data;
    },
    refetchOnWindowFocus: true,
    refetchOnMount: "always",
  });
}

function BalanceReadout({ balanceMicroUsd }: { balanceMicroUsd: number | null | undefined }) {
  const { t } = useTranslation("canvas");
  const isLow = balanceMicroUsd != null && balanceMicroUsd < LOW_BALANCE_MICRO_USD;
  return (
    <button
      type="button"
      onClick={() => openSettingsModal("billing")}
      title={t(isLow ? "topBar.addBalance" : "topBar.openBilling")}
      className={cn(
        "inline-flex h-8 shrink-0 items-center gap-1 rounded-full px-2.5 text-xs tabular-nums transition-colors hover:bg-accent/85",
        isLow ? "font-semibold text-primary" : "text-muted-foreground hover:text-foreground",
      )}
    >
      <LightningIcon aria-hidden="true" className="h-3.5 w-3.5 text-primary" weight="fill" />
      {balanceMicroUsd == null ? "…" : formatBalanceUsd(balanceMicroUsd)}
    </button>
  );
}

function ByokKeysTrigger() {
  const { t } = useTranslation("canvas");
  return (
    <button
      type="button"
      onClick={() => openSettingsModal("byok")}
      title={t("shortcutsMenus.byokTooltip")}
      aria-label={t("shortcutsMenus.byokKeys")}
      className="inline-flex h-8 shrink-0 items-center gap-1.5 rounded-full px-2.5 text-xs font-medium text-muted-foreground transition-colors hover:bg-accent/85 hover:text-foreground"
    >
      <KeyIcon aria-hidden="true" className="h-3.5 w-3.5 text-primary" />
      <span className="hidden sm:inline">{t("shortcutsMenus.byokKeys")}</span>
    </button>
  );
}

type ProjectMenuVariant = "floating" | "embedded";

const VARIANT_CLASS: Record<ProjectMenuVariant, string> = {
  floating: "h-10 rounded-full border border-border/80 bg-popover/75 px-1 backdrop-blur-md",
  embedded: "h-10",
};

/**
 * Project identity and its rarely used actions: back to projects, name (menu trigger), save
 * state and balance. Floats over the canvas when the Agent panel is closed and becomes the
 * panel's header when it is open.
 */
export function CanvasProjectMenu({
  projectName,
  onRename,
  onSave,
  isSaving,
  saveStatus,
  variant = "floating",
  trailing,
}: CanvasProjectMenuProps & { variant?: ProjectMenuVariant; trailing?: ReactNode }) {
  const { t } = useTranslation("canvas");
  const editor = useAgentStore((s) => s.editorRef);
  const [isRenaming, setIsRenaming] = useState(false);
  const [undoState, setUndoState] = useState({ canUndo: false, canRedo: false });
  const renameRequestedRef = useRef(false);
  const { data: user } = useCurrentUser();
  const balanceMicroUsd = user?.balanceMicroUsd;
  const isSelfHost = env.VITE_SELF_HOST_MODE;
  const billingEnabled = !isSelfHost;

  useEffect(() => {
    if (!user?.isAdmin || !env.VITE_TURNSTILE_SITE_KEY) return;
    void preloadGenerationTurnstile(env.VITE_API_URL).catch(() => undefined);
  }, [user?.isAdmin]);

  return (
    <div className={cn("flex min-w-0 items-center gap-0.5", VARIANT_CLASS[variant])}>
      <Link
        to={ROUTES.PROJECTS}
        aria-label={t("page.backToProjects")}
        title={t("page.backToProjects")}
        className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-muted-foreground transition-colors hover:bg-accent/85 hover:text-foreground"
      >
        <ArrowLeftIcon className="h-4 w-4" />
      </Link>
      <span aria-hidden="true" className="mx-0.5 h-4 w-px shrink-0 bg-border" />
      {isRenaming ? (
        <ProjectNameInput
          name={projectName}
          onRename={onRename}
          onDone={() => setIsRenaming(false)}
        />
      ) : (
        <DropdownMenu
          modal={false}
          onOpenChange={(open) => {
            if (open && editor) {
              setUndoState({
                canUndo: editor.getCanUndo(),
                canRedo: editor.getCanRedo(),
              });
            }
          }}
        >
          <DropdownMenuTrigger asChild>
            <button
              type="button"
              aria-label={t("topBar.projectMenu")}
              onDoubleClick={() => setIsRenaming(true)}
              className="flex h-8 min-w-0 items-center gap-1.5 rounded-full px-2.5 text-sm font-medium text-foreground transition-colors hover:bg-accent/85 data-[state=open]:bg-accent/85"
            >
              <span className="max-w-[28vw] truncate md:max-w-[240px]">{projectName}</span>
              <CaretDownIcon
                aria-hidden="true"
                className="h-3 w-3 shrink-0 text-muted-foreground"
              />
            </button>
          </DropdownMenuTrigger>
          <DropdownMenuContent
            align="start"
            sideOffset={8}
            className="z-320 w-60"
            onCloseAutoFocus={(event) => {
              if (!renameRequestedRef.current) return;
              renameRequestedRef.current = false;
              event.preventDefault();
              setIsRenaming(true);
            }}
          >
            <DropdownMenuItem onSelect={() => (renameRequestedRef.current = true)}>
              <PencilSimpleIcon />
              {t("topBar.rename")}
            </DropdownMenuItem>
            <DropdownMenuItem disabled={isSaving} onSelect={() => onSave?.()}>
              <FloppyDiskIcon />
              {t("topBar.saveNow")}
              <DropdownMenuShortcut>{SAVE_SHORTCUT}</DropdownMenuShortcut>
            </DropdownMenuItem>
            <DropdownMenuItem
              disabled={!editor}
              onSelect={() => {
                if (editor) openCanvasUploadPicker(editor);
              }}
            >
              <UploadSimpleIcon />
              {t("shortcutsMenus.importImages")}
            </DropdownMenuItem>
            <DropdownMenuSeparator />
            <DropdownMenuItem
              disabled={!editor || !undoState.canUndo}
              onSelect={() => editor?.undo()}
            >
              <ArrowCounterClockwiseIcon />
              {t("shortcutsMenus.undo")}
              <DropdownMenuShortcut>{UNDO_SHORTCUT}</DropdownMenuShortcut>
            </DropdownMenuItem>
            <DropdownMenuItem
              disabled={!editor || !undoState.canRedo}
              onSelect={() => editor?.redo()}
            >
              <ArrowClockwiseIcon />
              {t("shortcutsMenus.redo")}
              <DropdownMenuShortcut>{REDO_SHORTCUT}</DropdownMenuShortcut>
            </DropdownMenuItem>
            <DropdownMenuItem
              disabled={!editor}
              onSelect={() => editor?.zoomToFit({ animation: { duration: 200 } })}
            >
              <FrameCornersIcon />
              {t("shortcutsMenus.zoomToFit")}
              <DropdownMenuShortcut>⇧1</DropdownMenuShortcut>
            </DropdownMenuItem>
            <DropdownMenuItem
              onSelect={() => useCanvasRailStore.getState().setShortcutsModalOpen(true)}
            >
              <KeyboardIcon />
              {t("shortcutsMenus.shortcuts")}
              <DropdownMenuShortcut>?</DropdownMenuShortcut>
            </DropdownMenuItem>
            <DropdownMenuSeparator />
            {isSelfHost ? (
              <DropdownMenuItem onSelect={() => openSettingsModal("byok")}>
                <KeyIcon className="text-primary" />
                {t("shortcutsMenus.byokKeys")}
              </DropdownMenuItem>
            ) : billingEnabled ? (
              <DropdownMenuItem onSelect={() => openSettingsModal("billing")}>
                <LightningIcon weight="fill" className="text-primary" />
                <span className="flex-1">{t("topBar.balance")}</span>
                <span className="tabular-nums text-muted-foreground">
                  {balanceMicroUsd == null ? "…" : formatBalanceUsd(balanceMicroUsd)}
                </span>
                <span className="text-xs font-medium text-primary">{t("topBar.topUp")}</span>
              </DropdownMenuItem>
            ) : null}
            <DropdownMenuItem onSelect={() => openSettingsModal()}>
              <GearSixIcon />
              {t("topBar.settings")}
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      )}
      <SaveStatusText isSaving={isSaving} saveStatus={saveStatus} onSave={onSave} />
      <span aria-hidden="true" className="mx-0.5 h-4 w-px shrink-0 bg-border" />
      {isSelfHost ? (
        <ByokKeysTrigger />
      ) : billingEnabled ? (
        <BalanceReadout balanceMicroUsd={balanceMicroUsd} />
      ) : null}
      {trailing}
    </div>
  );
}
