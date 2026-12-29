import {
  ArrowClockwiseIcon,
  ArrowCounterClockwiseIcon,
  FloppyDiskIcon,
  FrameCornersIcon,
  KeyboardIcon,
  PencilSimpleIcon,
  UploadSimpleIcon,
} from "@phosphor-icons/react";
import { type ReactNode, useState } from "react";
import { useTranslation } from "react-i18next";
import {
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuShortcut,
} from "@/components/ui/dropdown-menu";
import { ROUTES } from "@/lib/routes";
import { useAgentStore } from "@/stores/use-agent-store";
import { useCanvasRailStore } from "@/stores/use-canvas-rail-store";
import { openCanvasUploadPicker } from "./canvas-media-card";
import {
  ProjectMenuAccountItems,
  ProjectMenuFrame,
  type ProjectMenuVariant,
  type ProjectSaveStatus,
} from "./canvas-project-menu-frame";

export interface CanvasProjectMenuProps {
  projectName: string;
  onRename?: (newName: string) => void;
  onSave?: () => void;
  isSaving: boolean;
  saveStatus: ProjectSaveStatus;
}

const IS_MAC = typeof navigator !== "undefined" && /Mac|iPhone|iPad/.test(navigator.platform);
const SAVE_SHORTCUT = IS_MAC ? "⌘S" : "Ctrl+S";
const UNDO_SHORTCUT = IS_MAC ? "⌘Z" : "Ctrl+Z";
const REDO_SHORTCUT = IS_MAC ? "⌘⇧Z" : "Ctrl+Shift+Z";

/** The design canvas project menu, bound to the tldraw editor. */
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
  const projectId = useAgentStore((s) => s.activeProjectId);

  return (
    <ProjectMenuFrame
      backTo={ROUTES.PROJECTS}
      backLabel={t("page.backToProjects")}
      projectName={projectName}
      maxNameLength={50}
      handoffScope={projectId}
      isRenaming={isRenaming}
      onRenamingChange={setIsRenaming}
      onRename={onRename}
      onSave={onSave}
      isSaving={isSaving}
      saveStatus={saveStatus}
      onMenuOpen={() => {
        if (editor) setUndoState({ canUndo: editor.getCanUndo(), canRedo: editor.getCanRedo() });
      }}
      variant={variant}
      trailing={trailing}
    >
      <DropdownMenuItem onSelectAfterClose={() => setIsRenaming(true)}>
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
      <DropdownMenuItem disabled={!editor || !undoState.canUndo} onSelect={() => editor?.undo()}>
        <ArrowCounterClockwiseIcon />
        {t("shortcutsMenus.undo")}
        <DropdownMenuShortcut>{UNDO_SHORTCUT}</DropdownMenuShortcut>
      </DropdownMenuItem>
      <DropdownMenuItem disabled={!editor || !undoState.canRedo} onSelect={() => editor?.redo()}>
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
        onSelectAfterClose={() => useCanvasRailStore.getState().setShortcutsModalOpen(true)}
      >
        <KeyboardIcon />
        {t("shortcutsMenus.shortcuts")}
        <DropdownMenuShortcut>?</DropdownMenuShortcut>
      </DropdownMenuItem>
      <DropdownMenuSeparator />
      <ProjectMenuAccountItems />
    </ProjectMenuFrame>
  );
}
