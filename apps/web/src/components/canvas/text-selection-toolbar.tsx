import { CopyIcon, TextTIcon } from "@phosphor-icons/react";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";
import { useEditor, useValue } from "tldraw";
import { Button } from "@/components/ui/button";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { getSelectionTools } from "@/lib/selection-tools";
import { copySvgToClipboard, serializeShapesToEditableSvg } from "@/lib/svg/canvas-svg-export";
import { useAIStore } from "@/stores/use-ai-store";
import { DecomposedGroupToolbar, isDecomposedGroupShape } from "./decomposed-group-toolbar";
import { SelectionLayerMenu } from "./selection-layer-menu";
import { TextLayoutPanel } from "./text-layout-panel";

/** Selection tools never open or close the independent layer tree. */
export function TextSelectionToolbar() {
  const editor = useEditor();
  const { t } = useTranslation("canvas");
  const editMode = useAIStore((s) => s.editMode);
  const selection = useValue("text and object tools", () => {
    const shapes = editor.getSelectedShapes();
    const tools = getSelectionTools(shapes);
    if (!tools || tools === "media" || tools === "svg") return null;
    const allText = tools === "text";
    if (
      editor.isIn("select.brushing") ||
      editor.isIn("select.translating") ||
      editor.isIn("select.resizing") ||
      editor.isIn("select.rotating")
    )
      return null;
    const bounds = editor.getSelectionPageBounds();
    if (!bounds) return null;
    const viewport = editor.getViewportScreenBounds();
    const point = editor.pageToScreen({ x: bounds.midX, y: bounds.y });
    const bottom = editor.pageToScreen({ x: bounds.midX, y: bounds.maxY });
    const decomposedGroupId =
      shapes.length === 1 && isDecomposedGroupShape(editor, shapes[0]) ? shapes[0].id : null;
    const canCopyEditableSvg = shapes.some(
      (s) => s.type === "svg" || s.type === "text" || s.type === "group",
    );
    const width = Math.min(
      decomposedGroupId ? 640 : shapes.length === 1 ? 304 : 380,
      viewport.w - 16,
    );
    const top = point.y - 52 >= viewport.y + 72 ? point.y - 52 : bottom.y + 12;
    return {
      allText,
      canCopyEditableSvg,
      decomposedGroupId,
      single: shapes.length === 1,
      count: shapes.length,
      key: shapes
        .map((s) => s.id)
        .sort()
        .join(),
      width,
      x: Math.max(viewport.x + 8, Math.min(point.x - width / 2, viewport.maxX - width - 8)),
      y: Math.max(viewport.y + 72, Math.min(top, viewport.maxY - 100)),
    };
  }, [editor]);
  if (!selection || editMode !== "normal") return null;
  return (
    <section
      aria-label={selection.allText ? t("textLayout.title") : t("layers.selectionActions")}
      key={selection.key}
      data-testid="text-selection-toolbar"
      className="pointer-events-auto fixed z-50 rounded-[10px] border border-border/80 bg-popover/95 p-2 text-foreground shadow-lg backdrop-blur-md overscroll-contain"
      style={{
        left: selection.x,
        top: selection.y,
        width: selection.width,
        maxHeight: `calc(100dvh - ${selection.y}px - 8px)`,
        overflowY: "auto",
      }}
      onPointerDown={(e) => e.stopPropagation()}
      onKeyDown={(e) => e.stopPropagation()}
      onWheel={(e) => {
        if (e.deltaX) e.preventDefault();
        e.stopPropagation();
      }}
    >
      {selection.decomposedGroupId ? (
        <DecomposedGroupToolbar groupId={selection.decomposedGroupId} />
      ) : selection.single && selection.allText ? (
        <TextLayoutPanel compact />
      ) : (
        <div className="flex min-w-0 flex-wrap items-center justify-between gap-1">
          <span className="shrink-0 text-[11px] text-muted-foreground">
            {t("floatingToolbar.selectedCount", { count: selection.count })}
          </span>
          <SelectionLayerMenu />
          {selection.canCopyEditableSvg && (
            <Button
              variant="ghost"
              size="sm"
              className="h-8 rounded-[6px] px-2 text-xs"
              onClick={() => {
                const svg = serializeShapesToEditableSvg(editor, editor.getSelectedShapes());
                if (!svg) return;
                void copySvgToClipboard(svg).then(
                  () => toast.success(t("svgToolbar.copiedSvg")),
                  () => toast.error(t("svgToolbar.copyFailed")),
                );
              }}
            >
              <CopyIcon />
              {t("svgToolbar.copySvg")}
            </Button>
          )}
          {selection.allText && (
            <Popover>
              <PopoverTrigger asChild>
                <Button variant="ghost" size="sm" className="h-8 rounded-[6px] px-2 text-xs">
                  <TextTIcon />
                  {t("textLayout.title")}
                </Button>
              </PopoverTrigger>
              <PopoverContent
                collisionPadding={8}
                style={{ zIndex: 300 }}
                className="w-72 max-w-[calc(100vw-16px)] max-h-[min(65dvh,var(--radix-popover-content-available-height))] overflow-x-hidden overflow-y-auto overscroll-contain rounded-[10px] p-3"
                onOpenAutoFocus={(e) => e.preventDefault()}
                onCloseAutoFocus={(e) => e.preventDefault()}
                onWheel={(e) => {
                  if (e.deltaX) e.preventDefault();
                  e.stopPropagation();
                }}
              >
                <TextLayoutPanel />
              </PopoverContent>
            </Popover>
          )}
        </div>
      )}
    </section>
  );
}
