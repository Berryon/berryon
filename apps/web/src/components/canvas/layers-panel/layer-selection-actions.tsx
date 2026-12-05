import { CaretDownIcon, PlusIcon, StackIcon } from "@phosphor-icons/react";
import { useTranslation } from "react-i18next";
import { createShapeId, type TLShapeId, toRichText, useEditor, useValue } from "tldraw";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSub,
  DropdownMenuSubContent,
  DropdownMenuSubTrigger,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { requestCanvasSave } from "@/lib/canvas-events";
import {
  canMoveLayers,
  editableSiblings,
  groupLayers,
  moveLayers,
  selectionRoots,
  ungroupLayers,
} from "@/lib/canvas-layer-actions";

export function LayerSelectionActions({ showAddText = true }: { showAddText?: boolean } = {}) {
  const editor = useEditor();
  const { t } = useTranslation("canvas");
  const shapes = useValue("layer selection actions", () => editor.getSelectedShapes(), [editor]);
  const groups = useValue(
    "layer groups",
    () => editor.getCurrentPageShapesSorted().filter((s) => s.type === "group"),
    [editor],
  );
  const ids = selectionRoots(
    editor,
    shapes.map((s) => s.id),
  );
  const canEdit = editableSiblings(editor, ids);
  const destinations = groups.filter(
    (s) => canMoveLayers(editor, ids, s.id) && s.id !== shapes[0]?.parentId,
  );
  const parent = shapes[0] && editor.getShape(shapes[0].parentId);
  const mutate = (fn: () => void) => {
    editor.markHistoryStoppingPoint();
    editor.run(fn);
    requestCanvasSave();
  };
  const addText = () => {
    const selected = editor.getOnlySelectedShape();
    if (selected && editor.isShapeOrAncestorLocked(selected)) return;
    const targetParent =
      selected?.type === "group"
        ? selected.id
        : (selected?.parentId ?? editor.getFocusedGroupId() ?? editor.getCurrentPageId());
    const bounds = selected ? editor.getShapePageBounds(selected) : editor.getViewportPageBounds();
    if (!bounds) return;
    const id = createShapeId();
    mutate(() => {
      editor.createShape({
        id,
        type: "text",
        parentId: editor.getCurrentPageId(),
        x: selected ? bounds.x + bounds.w * 0.1 : bounds.x + bounds.w * 0.36,
        y: selected ? bounds.y + bounds.h * 0.1 : bounds.y + bounds.h * 0.35,
        props: {
          w: selected ? Math.max(100, bounds.w * 0.8) : 320,
          autoSize: false,
          richText: toRichText(""),
        },
      });
      editor.reparentShapes([id], targetParent);
      editor.select(id);
      editor.setEditingShape(id);
      editor.setCurrentTool("select.editing_shape");
    });
  };
  return (
    <div className={showAddText ? "mt-3 space-y-2 border-t border-border/60 pt-3" : "space-y-2"}>
      <div className={showAddText ? "grid grid-cols-2 gap-2" : "grid grid-cols-1"}>
        {showAddText && (
          <Button
            size="sm"
            variant="outline"
            className="h-8 min-w-0 rounded-[6px] px-2 text-xs"
            disabled={shapes.some((s) => editor.isShapeOrAncestorLocked(s))}
            onClick={addText}
          >
            <PlusIcon />
            {t("contextMenu.addText")}
          </Button>
        )}
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button
              size="sm"
              variant="ghost"
              className="h-8 min-w-0 rounded-[6px] px-2 text-xs"
              disabled={!ids.length}
            >
              <StackIcon />
              {t("layers.organize")}
              <CaretDownIcon />
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" className="z-[310]">
            <DropdownMenuItem
              disabled={!canEdit || ids.length < 2}
              onSelect={() =>
                groupLayers(editor, () => window.confirm(t("layers.groupOrderWarning")))
              }
            >
              {t("layers.group")}
            </DropdownMenuItem>
            <DropdownMenuItem
              disabled={!canEdit || !shapes.every((s) => s.type === "group")}
              onSelect={() => ungroupLayers(editor)}
            >
              {t("layers.ungroup")}
            </DropdownMenuItem>
            {parent?.type === "group" && (
              <DropdownMenuItem
                disabled={!canEdit}
                onSelect={() => moveLayers(editor, ids, parent.parentId)}
              >
                {t("layers.moveOut")}
              </DropdownMenuItem>
            )}
            {destinations.length > 0 && (
              <DropdownMenuSub>
                <DropdownMenuSubTrigger>{t("layers.moveInto")}</DropdownMenuSubTrigger>
                <DropdownMenuSubContent className="z-[320] max-w-[min(240px,calc(100vw-32px))]">
                  {destinations.map((s) => (
                    <DropdownMenuItem
                      key={s.id}
                      onSelect={() => moveLayers(editor, ids, s.id as TLShapeId)}
                    >
                      <span className="truncate">
                        {typeof s.meta.name === "string" ? s.meta.name : t("layers.untitled.group")}
                      </span>
                    </DropdownMenuItem>
                  ))}
                </DropdownMenuSubContent>
              </DropdownMenuSub>
            )}
          </DropdownMenuContent>
        </DropdownMenu>
      </div>
      {ids.length > 1 && (
        <div className="grid grid-cols-3 gap-1 rounded-[8px] bg-background/40 p-1">
          {(
            ["left", "center-horizontal", "right", "top", "center-vertical", "bottom"] as const
          ).map((operation) => (
            <Button
              key={operation}
              className="h-8 min-w-0 rounded-[6px] px-1 text-[11px]"
              size="sm"
              variant="ghost"
              disabled={!canEdit}
              onClick={() => mutate(() => editor.alignShapes(ids, operation))}
            >
              {t(`layers.align.${operation}`)}
            </Button>
          ))}
          {(["horizontal", "vertical"] as const).map((direction) => (
            <Button
              key={direction}
              className="h-8 min-w-0 rounded-[6px] px-1 text-[11px]"
              size="sm"
              variant="ghost"
              disabled={!canEdit || ids.length < 3}
              onClick={() => mutate(() => editor.distributeShapes(ids, direction))}
            >
              {t(`layers.distribute.${direction}`)}
            </Button>
          ))}
        </div>
      )}
    </div>
  );
}
