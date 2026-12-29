import { useTranslation } from "react-i18next";
import { useCanvasRailStore } from "@/stores/use-canvas-rail-store";
import { ShortcutsDialog } from "./canvas-shortcuts-dialog";

interface ShortcutEntry {
  labelKey: string;
  keys: readonly string[];
}

interface ShortcutColumn {
  headingKey: string;
  items: readonly ShortcutEntry[];
}

const IS_MAC =
  typeof navigator !== "undefined" && navigator.platform.toUpperCase().indexOf("MAC") >= 0;

const MOD = IS_MAC ? "⌘" : "Ctrl";
const ALT = IS_MAC ? "⌥" : "Alt";

const SHORTCUT_COLUMNS: readonly ShortcutColumn[] = [
  {
    headingKey: "shortcutsMenus.shortcutsModal.columns.tools",
    items: [
      { labelKey: "shortcutsMenus.shortcutsModal.items.toolSelect", keys: ["V"] },
      { labelKey: "shortcutsMenus.shortcutsModal.items.toolHand", keys: ["H"] },
      { labelKey: "shortcutsMenus.shortcutsModal.items.toolFrame", keys: ["F"] },
      { labelKey: "shortcutsMenus.shortcutsModal.items.toolRectangle", keys: ["R"] },
      { labelKey: "shortcutsMenus.shortcutsModal.items.toolEllipse", keys: ["O"] },
      { labelKey: "shortcutsMenus.shortcutsModal.items.toolLine", keys: ["L"] },
      { labelKey: "shortcutsMenus.shortcutsModal.items.toolArrow", keys: ["⇧", "L"] },
      { labelKey: "shortcutsMenus.shortcutsModal.items.toolText", keys: ["T"] },
      { labelKey: "shortcutsMenus.shortcutsModal.items.toolDraw", keys: ["P"] },
      { labelKey: "shortcutsMenus.shortcutsModal.items.toolImageCard", keys: ["A"] },
      { labelKey: "shortcutsMenus.shortcutsModal.items.toolVideoCard", keys: ["S"] },
      { labelKey: "shortcutsMenus.shortcutsModal.items.toolComment", keys: ["C"] },
      { labelKey: "shortcutsMenus.shortcutsModal.items.toolAutoLayout", keys: ["⇧", "A"] },
      { labelKey: "shortcutsMenus.shortcutsModal.items.toolShortcuts", keys: ["?"] },
    ],
  },
  {
    headingKey: "shortcutsMenus.shortcutsModal.columns.edit",
    items: [
      { labelKey: "shortcutsMenus.shortcutsModal.items.editUndo", keys: [MOD, "Z"] },
      { labelKey: "shortcutsMenus.shortcutsModal.items.editRedo", keys: [MOD, "⇧", "Z"] },
      { labelKey: "shortcutsMenus.shortcutsModal.items.editCut", keys: [MOD, "X"] },
      { labelKey: "shortcutsMenus.shortcutsModal.items.editCopy", keys: [MOD, "C"] },
      { labelKey: "shortcutsMenus.shortcutsModal.items.editPaste", keys: [MOD, "V"] },
      { labelKey: "shortcutsMenus.shortcutsModal.items.editDuplicate", keys: [MOD, "D"] },
      { labelKey: "shortcutsMenus.shortcutsModal.items.editSelectAll", keys: [MOD, "A"] },
      { labelKey: "shortcutsMenus.shortcutsModal.items.editDelete", keys: ["⌫"] },
      { labelKey: "shortcutsMenus.shortcutsModal.items.editDeselect", keys: ["Esc"] },
    ],
  },
  {
    headingKey: "shortcutsMenus.shortcutsModal.columns.view",
    items: [
      { labelKey: "shortcutsMenus.shortcutsModal.items.viewZoomIn", keys: [MOD, "+"] },
      { labelKey: "shortcutsMenus.shortcutsModal.items.viewZoomOut", keys: [MOD, "-"] },
      { labelKey: "shortcutsMenus.shortcutsModal.items.viewZoomReset", keys: [MOD, "0"] },
      { labelKey: "shortcutsMenus.shortcutsModal.items.viewZoomToFit", keys: ["⇧", "1"] },
      { labelKey: "shortcutsMenus.shortcutsModal.items.viewZoomToSelection", keys: ["⇧", "2"] },
      { labelKey: "shortcutsMenus.shortcutsModal.items.viewToggleAgent", keys: [MOD, "/"] },
    ],
  },
  {
    headingKey: "shortcutsMenus.shortcutsModal.columns.layer",
    items: [
      { labelKey: "shortcutsMenus.shortcutsModal.items.layerGroup", keys: [MOD, "G"] },
      { labelKey: "shortcutsMenus.shortcutsModal.items.layerUngroup", keys: [MOD, "⇧", "G"] },
      { labelKey: "shortcutsMenus.shortcutsModal.items.layerBringToFront", keys: ["]"] },
      { labelKey: "shortcutsMenus.shortcutsModal.items.layerMoveUp", keys: [MOD, "]"] },
      { labelKey: "shortcutsMenus.shortcutsModal.items.layerMoveDown", keys: [MOD, "["] },
      { labelKey: "shortcutsMenus.shortcutsModal.items.layerSendToBack", keys: ["["] },
      {
        labelKey: "shortcutsMenus.shortcutsModal.items.layerToggleVisibility",
        keys: [MOD, "⇧", "H"],
      },
      { labelKey: "shortcutsMenus.shortcutsModal.items.layerToggleLock", keys: [MOD, "⇧", "L"] },
      { labelKey: "shortcutsMenus.shortcutsModal.items.layerMerge", keys: [MOD, "E"] },
      { labelKey: "shortcutsMenus.shortcutsModal.items.layerFlipHorizontal", keys: ["⇧", "H"] },
      { labelKey: "shortcutsMenus.shortcutsModal.items.layerFlipVertical", keys: ["⇧", "V"] },
    ],
  },
  {
    headingKey: "shortcutsMenus.shortcutsModal.columns.align",
    items: [
      { labelKey: "shortcutsMenus.shortcutsModal.items.alignLeft", keys: [ALT, "A"] },
      { labelKey: "shortcutsMenus.shortcutsModal.items.alignRight", keys: [ALT, "D"] },
      { labelKey: "shortcutsMenus.shortcutsModal.items.alignTop", keys: [ALT, "W"] },
      { labelKey: "shortcutsMenus.shortcutsModal.items.alignBottom", keys: [ALT, "S"] },
      { labelKey: "shortcutsMenus.shortcutsModal.items.alignCenterHorizontal", keys: [ALT, "H"] },
      { labelKey: "shortcutsMenus.shortcutsModal.items.alignCenterVertical", keys: [ALT, "V"] },
      {
        labelKey: "shortcutsMenus.shortcutsModal.items.distributeHorizontal",
        keys: [ALT, "⇧", "H"],
      },
      {
        labelKey: "shortcutsMenus.shortcutsModal.items.distributeVertical",
        keys: [ALT, "⇧", "V"],
      },
    ],
  },
];

export function CanvasShortcutsModal() {
  const { t } = useTranslation("canvas");
  const open = useCanvasRailStore((s) => s.shortcutsModalOpen);
  const setOpen = useCanvasRailStore((s) => s.setShortcutsModalOpen);

  return (
    <ShortcutsDialog
      open={open}
      onOpenChange={setOpen}
      columns={SHORTCUT_COLUMNS.map((column) => ({
        heading: t(column.headingKey),
        items: column.items.map((item) => ({ label: t(item.labelKey), keys: item.keys })),
      }))}
    />
  );
}
