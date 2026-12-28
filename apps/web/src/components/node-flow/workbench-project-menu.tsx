import {
  ArrowClockwiseIcon,
  ArrowCounterClockwiseIcon,
  FloppyDiskIcon,
  FrameCornersIcon,
  KeyboardIcon,
  PencilSimpleIcon,
  PlusIcon,
  UploadSimpleIcon,
  UsersIcon,
} from "@phosphor-icons/react";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import {
  ProjectMenuAccountItems,
  ProjectMenuFrame,
  type ProjectMenuVariant,
} from "@/components/canvas/canvas-project-menu-frame";
import {
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuShortcut,
} from "@/components/ui/dropdown-menu";
import { ROUTES } from "@/lib/routes";
import { type NodeFlowSaveState, useNodeFlowSaveStatus } from "./save-status";
import { isMacPlatform } from "./shortcuts";

export interface NodeFlowProjectMenuProps {
  projectId: string;
  title: string;
  onRename: (title: string) => void;
  saveState: NodeFlowSaveState | null;
  onSave: () => void;
  disabled: boolean;
  canUndo: boolean;
  canRedo: boolean;
  onUndo: () => void;
  onRedo: () => void;
  onUpload: () => void;
  onFit: () => void;
  onShortcuts: () => void;
  onNew: () => void;
  onPublishShowcase?: () => void;
}

export function NodeFlowProjectMenu({
  variant,
  ...menu
}: NodeFlowProjectMenuProps & { variant: ProjectMenuVariant }) {
  const { t } = useTranslation(["nodeFlow", "canvas"]);
  const [renaming, setRenaming] = useState(false);
  const saveStatus = useNodeFlowSaveStatus(menu.saveState);
  const mod = isMacPlatform() ? "⌘" : "Ctrl+";
  const shift = isMacPlatform() ? "⇧" : "Shift+";
  return (
    <ProjectMenuFrame
      backTo={ROUTES.FLOW_SHOWCASES}
      backLabel={t("backToVideos")}
      projectName={menu.title || t("newProject")}
      maxNameLength={50}
      handoffScope={menu.projectId}
      isRenaming={renaming && !menu.disabled}
      onRenamingChange={setRenaming}
      onRename={menu.onRename}
      onSave={menu.onSave}
      isSaving={saveStatus === "saving"}
      saveStatus={saveStatus}
      variant={variant}
      balanceInMenuOnPhone={variant === "floating"}
      statusIconOnly
      balanceHidden={variant === "embedded" && saveStatus !== "idle"}
    >
      <DropdownMenuItem disabled={menu.disabled} onSelectAfterClose={() => setRenaming(true)}>
        <PencilSimpleIcon />
        {t("canvas:topBar.rename")}
      </DropdownMenuItem>
      <DropdownMenuItem disabled={menu.disabled} onSelect={menu.onSave}>
        <FloppyDiskIcon />
        {t("canvas:topBar.saveNow")}
        <DropdownMenuShortcut>{`${mod}S`}</DropdownMenuShortcut>
      </DropdownMenuItem>
      <DropdownMenuItem disabled={menu.disabled} onSelect={menu.onUpload}>
        <UploadSimpleIcon />
        {t("workbench.upload")}
      </DropdownMenuItem>
      <DropdownMenuSeparator />
      <DropdownMenuItem disabled={menu.disabled || !menu.canUndo} onSelect={menu.onUndo}>
        <ArrowCounterClockwiseIcon />
        {t("canvas:shortcutsMenus.undo")}
        <DropdownMenuShortcut>{`${mod}Z`}</DropdownMenuShortcut>
      </DropdownMenuItem>
      <DropdownMenuItem disabled={menu.disabled || !menu.canRedo} onSelect={menu.onRedo}>
        <ArrowClockwiseIcon />
        {t("canvas:shortcutsMenus.redo")}
        <DropdownMenuShortcut>{`${mod}${shift}Z`}</DropdownMenuShortcut>
      </DropdownMenuItem>
      <DropdownMenuItem onSelect={menu.onFit}>
        <FrameCornersIcon />
        {t("canvas:shortcutsMenus.zoomToFit")}
        <DropdownMenuShortcut>{`${shift}1`}</DropdownMenuShortcut>
      </DropdownMenuItem>
      <DropdownMenuItem onSelectAfterClose={menu.onShortcuts}>
        <KeyboardIcon />
        {t("canvas:shortcutsMenus.shortcuts")}
        <DropdownMenuShortcut>?</DropdownMenuShortcut>
      </DropdownMenuItem>
      <DropdownMenuSeparator />
      <DropdownMenuItem onSelect={menu.onNew}>
        <PlusIcon />
        {t("workbench.newCanvas")}
      </DropdownMenuItem>
      {menu.onPublishShowcase ? (
        <DropdownMenuItem disabled={menu.disabled} onSelectAfterClose={menu.onPublishShowcase}>
          <UsersIcon />
          {t("showcase.publish.menuItem")}
        </DropdownMenuItem>
      ) : null}
      <DropdownMenuSeparator />
      <ProjectMenuAccountItems />
    </ProjectMenuFrame>
  );
}
