import { useTranslation } from "react-i18next";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { useCanvasRailStore } from "@/stores/use-canvas-rail-store";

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
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogContent
        style={{ zIndex: 520 }}
        onKeyDown={(event) => {
          if (event.key === "?" && !event.metaKey && !event.ctrlKey && !event.altKey) {
            event.preventDefault();
            setOpen(false);
          }
        }}
        className="top-auto bottom-4 left-1/2 max-h-[min(78dvh,640px)] w-[min(96vw,1080px)] max-w-none -translate-x-1/2 translate-y-0 overflow-y-auto rounded-2xl border border-white/12 bg-zinc-950/95 p-5 text-zinc-100 shadow-[0_28px_80px_rgba(0,0,0,0.72)] backdrop-blur-xl data-[state=closed]:slide-out-to-bottom-4 data-[state=open]:slide-in-from-bottom-4 sm:bottom-6 sm:p-6"
      >
        <DialogHeader className="pb-1 text-left">
          <DialogTitle className="text-base font-semibold text-zinc-50">
            {t("shortcutsMenus.shortcutsModal.title")}
          </DialogTitle>
          <DialogDescription className="sr-only">
            {t("shortcutsMenus.shortcutsModal.title")}
          </DialogDescription>
        </DialogHeader>

        <div className="grid grid-cols-2 gap-x-6 gap-y-5 sm:grid-cols-3 lg:grid-cols-5">
          {SHORTCUT_COLUMNS.map((column) => (
            <section key={column.headingKey} className="min-w-0 space-y-2.5">
              <h3 className="border-b border-white/10 pb-1.5 text-[11px] font-semibold uppercase tracking-wider text-zinc-400">
                {t(column.headingKey)}
              </h3>
              <ul className="space-y-1.5">
                {column.items.map((item) => (
                  <li
                    key={item.labelKey}
                    className="flex items-center justify-between gap-2 text-xs leading-5"
                  >
                    <span className="min-w-0 truncate text-zinc-200" title={t(item.labelKey)}>
                      {t(item.labelKey)}
                    </span>
                    <span className="flex shrink-0 items-center gap-0.5">
                      {item.keys.map((keyLabel, index) => (
                        <kbd
                          // biome-ignore lint/suspicious/noArrayIndexKey: static shortcut key sequence
                          key={`${item.labelKey}-${index}`}
                          className="inline-flex min-w-5 items-center justify-center rounded border border-white/15 bg-white/8 px-1.5 py-0.5 font-sans text-[10px] font-medium leading-none text-zinc-200"
                        >
                          {keyLabel}
                        </kbd>
                      ))}
                    </span>
                  </li>
                ))}
              </ul>
            </section>
          ))}
        </div>
      </DialogContent>
    </Dialog>
  );
}
