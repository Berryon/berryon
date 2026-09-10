import { useTranslation } from "react-i18next";
import { createShapeId, type TLShapeId, toRichText, useEditor, useValue } from "tldraw";
import { Button } from "@/components/ui/button";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { requestCanvasSave } from "@/lib/canvas-events";
import {
  canMoveLayers,
  editableSiblings,
  groupLayers,
  moveLayers,
  selectionRoots,
  ungroupLayers,
} from "@/lib/canvas-layer-actions";
import { ArtworkExportControls } from "./artwork-export-controls";

export function LayerSelectionActions() {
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
    <div className="space-y-2 border-t border-border pt-2 mt-2">
      <div className="flex flex-wrap gap-1">
        <Button
          size="sm"
          variant="ghost"
          disabled={shapes.some((s) => editor.isShapeOrAncestorLocked(s))}
          onClick={addText}
        >
          {t("contextMenu.addText")}
        </Button>
        <Button
          size="sm"
          variant="ghost"
          disabled={!canEdit || ids.length < 2}
          onClick={() => {
            groupLayers(editor, () => window.confirm(t("layers.groupOrderWarning")));
          }}
        >
          {t("layers.group")}
        </Button>
        <Button
          size="sm"
          variant="ghost"
          disabled={!canEdit || !shapes.every((s) => s.type === "group")}
          onClick={() => ungroupLayers(editor)}
        >
          {t("layers.ungroup")}
        </Button>
        {parent?.type === "group" && (
          <Button
            size="sm"
            variant="ghost"
            disabled={!canEdit}
            onClick={() => moveLayers(editor, ids, parent.parentId)}
          >
            {t("layers.moveOut")}
          </Button>
        )}
      </div>
      {!!ids.length && (
        <Select value="" onValueChange={(value) => moveLayers(editor, ids, value as TLShapeId)}>
          <SelectTrigger className="h-8" aria-label={t("layers.moveInto")}>
            <SelectValue placeholder={t("layers.moveInto")} />
          </SelectTrigger>
          <SelectContent>
            {groups
              .filter((s) => canMoveLayers(editor, ids, s.id) && s.id !== shapes[0]?.parentId)
              .map((s) => (
                <SelectItem key={s.id} value={s.id}>
                  {typeof s.meta.name === "string" ? s.meta.name : t("layers.untitled.group")}
                </SelectItem>
              ))}
          </SelectContent>
        </Select>
      )}
      {ids.length > 1 && (
        <div className="flex flex-wrap gap-1">
          {(
            ["left", "center-horizontal", "right", "top", "center-vertical", "bottom"] as const
          ).map((operation) => (
            <Button
              key={operation}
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
      <ArtworkExportControls shapes={shapes} />
    </div>
  );
}
