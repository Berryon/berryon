import { StackIcon } from "@phosphor-icons/react";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { useEditor, useValue } from "tldraw";
import { Button } from "@/components/ui/button";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { editableSiblings, reorderLayers } from "@/lib/canvas-layer-actions";
import { useCanvasRailStore } from "@/stores/use-canvas-rail-store";
import { LayerSelectionActions } from "./layers-panel/layer-selection-actions";

export function SelectionLayerMenu() {
  const editor = useEditor();
  const [open, setOpen] = useState(false);
  const { t } = useTranslation("canvas");
  const ids = useValue("layer menu selection", () => editor.getSelectedShapeIds(), [editor]);
  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <Button variant="ghost" size="sm" className="h-8 rounded-[6px] px-2 text-xs">
          <StackIcon />
          {t("layers.selectionActions")}
        </Button>
      </PopoverTrigger>
      <PopoverContent
        data-testid="selection-layer-menu"
        side="bottom"
        collisionPadding={8}
        style={{ zIndex: 300 }}
        className="w-64 max-w-[calc(100vw-16px)] max-h-[min(65dvh,var(--radix-popover-content-available-height))] space-y-3 overflow-x-hidden overflow-y-auto overscroll-contain rounded-[10px] p-3"
        onOpenAutoFocus={(e) => e.preventDefault()}
        onCloseAutoFocus={(e) => e.preventDefault()}
        onWheel={(e) => {
          if (e.deltaX) e.preventDefault();
          e.stopPropagation();
        }}
      >
        <p className="text-xs font-medium">{t("contextMenu.layer")}</p>
        <div className="grid grid-cols-2 gap-1">
          {(["front", "forward", "backward", "back"] as const).map((action) => (
            <Button
              key={action}
              variant="ghost"
              size="sm"
              className="h-8 rounded-[6px] px-2 text-xs"
              disabled={!editableSiblings(editor, ids)}
              onClick={() => reorderLayers(editor, action, ids)}
            >
              {t(`layers.${action}`)}
            </Button>
          ))}
        </div>
        <LayerSelectionActions showAddText={false} />
        <Button
          variant="outline"
          size="sm"
          className="h-8 w-full rounded-[6px] text-xs"
          onClick={() => {
            setOpen(false);
            useCanvasRailStore.getState().requestPanel("layers");
          }}
        >
          {t("layers.viewInLayers")}
        </Button>
      </PopoverContent>
    </Popover>
  );
}
