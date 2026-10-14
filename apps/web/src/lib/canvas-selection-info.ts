import { type Editor, react, type TLAssetId } from "tldraw";
import type { SelectedShapeInfo, SelectedShapeItem } from "@/stores/agent-store-types";
import type { ImageMeta } from "./image-assets";

type SelectionInfoEditor = Pick<Editor, "getSelectedShapeIds" | "getShape" | "getAsset">;

export function observeCanvasSelectionInfo(
  editor: SelectionInfoEditor,
  update: (info: SelectedShapeInfo | null) => void,
) {
  // Track selected records and assets, so camera changes cannot notify the chat.
  return react("canvas selected shape info", () => {
    const ids = editor.getSelectedShapeIds();
    if (ids.length === 0) {
      update(null);
      return;
    }
    const items: SelectedShapeItem[] = [];
    for (const id of ids) {
      const shape = editor.getShape(id);
      if (!shape) continue;
      const item: SelectedShapeItem = { id: shape.id, type: shape.type, label: shape.type };
      if (shape.type === "image" || shape.type === "video") {
        const assetId = (shape.props as { assetId?: string }).assetId;
        if (assetId) {
          const asset = editor.getAsset(assetId as TLAssetId);
          if (asset && "props" in asset) {
            item.thumbnailUrl = (asset.props as { src?: string }).src ?? undefined;
          }
        }
        const meta = shape.meta as ImageMeta | undefined;
        if (meta?.name) item.label = meta.name;
      } else if (shape.type === "storyboard-table") {
        const props = shape.props as { characters?: Array<{ thumbnailUrl?: string }> };
        item.thumbnailUrl = props.characters?.[0]?.thumbnailUrl ?? undefined;
      }
      items.push(item);
    }
    update({ count: ids.length, items });
  });
}
