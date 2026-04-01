import { useMemo } from "react";
import { useEditor } from "tldraw";

export interface MentionItem {
  id: string;
  name: string;
  type: "character" | "image";
  thumbnailUrl: string;
  referenceUrls?: string[];
}

/**
 * Scans the tldraw canvas for mentionable items:
 * - Characters from storyboard table shapes
 * - Named image shapes
 *
 * Returns items filtered by an optional query string.
 */
export function useMentionItems(): MentionItem[] {
  const editor = useEditor();

  return useMemo(() => {
    const items: MentionItem[] = [];
    const shapes = editor.getCurrentPageShapes();

    for (const shape of shapes) {
      // Characters from storyboard tables
      if (shape.type === "storyboard-table") {
        const props = shape.props as {
          characters?: Array<{
            shapeId: string;
            name: string;
            thumbnailUrl: string;
            referenceUrls: string[];
          }>;
        };
        if (props.characters) {
          for (const char of props.characters) {
            if (!char.name) continue;
            items.push({
              id: `char-${char.shapeId}`,
              name: char.name,
              type: "character",
              thumbnailUrl: char.thumbnailUrl,
              referenceUrls: char.referenceUrls,
            });
          }
        }
      }

      // Named image shapes
      if (shape.type === "image") {
        const meta = shape.meta as { name?: string; source?: string } | undefined;
        if (!meta?.name) continue;

        const assetId = (shape.props as { assetId?: string }).assetId;
        let thumbnailUrl = "";
        if (assetId) {
          const asset = editor.getAsset(assetId as any);
          if (asset && "props" in asset) {
            thumbnailUrl = (asset.props as { src?: string }).src ?? "";
          }
        }

        items.push({
          id: `img-${shape.id}`,
          name: meta.name,
          type: "image",
          thumbnailUrl,
        });
      }
    }

    return items;
  }, [editor]);
}

/**
 * Filter mention items by a query string (case-insensitive prefix/substring match).
 */
export function filterMentionItems(items: MentionItem[], query: string): MentionItem[] {
  if (!query) return items;
  const lowerQuery = query.toLowerCase();
  return items.filter((item) => item.name.toLowerCase().includes(lowerQuery));
}
