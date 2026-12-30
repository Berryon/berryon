import { useTranslation } from "react-i18next";
import { ShortcutsDialog } from "@/components/canvas/canvas-shortcuts-dialog";

export interface NodeFlowShortcutSection {
  heading: string;
  rows: readonly { label: string; keys: readonly string[] }[];
}

export function isMacPlatform(): boolean {
  return typeof navigator === "undefined" || /mac|iphone|ipad/i.test(navigator.platform);
}

const canvasItem = (name: string) => `canvas:shortcutsMenus.shortcutsModal.items.${name}`;
const canvasColumn = (name: string) => `canvas:shortcutsMenus.shortcutsModal.columns.${name}`;

/** Every shortcut the canvas implements: the editor, the shell and the video player. */
export function nodeFlowShortcutSections(mac: boolean): NodeFlowShortcutSection[] {
  const mod = mac ? "⌘" : "Ctrl";
  const shift = mac ? "⇧" : "Shift";
  return [
    {
      heading: canvasColumn("tools"),
      rows: [
        { label: canvasItem("toolSelect"), keys: ["V"] },
        { label: canvasItem("toolHand"), keys: ["H"] },
        { label: canvasItem("toolComment"), keys: ["C"] },
        { label: "shortcuts.search", keys: [mod, "F"] },
        { label: canvasItem("viewToggleAgent"), keys: [mod, "/"] },
        { label: canvasItem("toolShortcuts"), keys: ["?"] },
      ],
    },
    {
      heading: canvasColumn("edit"),
      rows: [
        { label: canvasItem("editUndo"), keys: [mod, "Z"] },
        { label: canvasItem("editRedo"), keys: [mod, shift, "Z"] },
        { label: canvasItem("editCopy"), keys: [mod, "C"] },
        { label: canvasItem("editPaste"), keys: [mod, "V"] },
        { label: canvasItem("editDuplicate"), keys: [mod, "D"] },
        { label: canvasItem("editDelete"), keys: [mac ? "⌫" : "Backspace"] },
        { label: canvasItem("editDeselect"), keys: ["Esc"] },
      ],
    },
    {
      heading: canvasColumn("view"),
      rows: [
        { label: canvasItem("viewZoomIn"), keys: [mod, "+"] },
        { label: canvasItem("viewZoomOut"), keys: [mod, "-"] },
        { label: canvasItem("viewZoomReset"), keys: [mod, "0"] },
        { label: canvasItem("viewZoomToFit"), keys: [shift, "1"] },
        { label: "shortcuts.pan", keys: ["Space"] },
      ],
    },
    {
      heading: "shortcuts.video",
      rows: [
        { label: "shortcuts.videoPlay", keys: ["Space"] },
        { label: "shortcuts.videoSeek", keys: ["←", "→"] },
        { label: "shortcuts.videoSeekLarge", keys: [shift, "←", "→"] },
        { label: "shortcuts.videoVolume", keys: [shift, "↑", "↓"] },
        { label: "shortcuts.videoMute", keys: ["M"] },
      ],
    },
  ];
}

export function NodeFlowShortcutsDialog({
  open,
  onOpenChange,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const { t } = useTranslation(["nodeFlow", "canvas"]);
  return (
    <ShortcutsDialog
      open={open}
      onOpenChange={onOpenChange}
      columns={nodeFlowShortcutSections(isMacPlatform()).map((section) => ({
        heading: t(section.heading),
        items: section.rows.map((row) => ({ label: t(row.label), keys: row.keys })),
      }))}
    />
  );
}
