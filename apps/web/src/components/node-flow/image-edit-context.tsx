import type { NodeFlowDocument } from "@repo/shared";
import { createContext, type ReactNode, useCallback, useContext, useMemo, useRef } from "react";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";
import type { NormalizedCropRect } from "@/lib/image-crop-utils";
import { createNodeFlowNode, getNodeFlowNodeSize } from "@/lib/node-flow";
import {
  exportNodeFlowImageCrop,
  exportNodeFlowImageGridTiles,
  exportNodeFlowImageResize,
  nodeFlowImageDerivativeFileName,
  nodeFlowImageDerivativeTitle,
  nodeFlowImageGridTileFileName,
  nodeFlowImageGridTileTitle,
  uploadNodeFlowImageDerivative,
} from "@/lib/node-flow-image-derivative";
import type {
  NodeFlowImageDerivative,
  NodeFlowImageEditSize,
  NodeFlowImageEditSource,
} from "@/lib/node-flow-image-edit-types";
import {
  NODE_FLOW_IMAGE_GRID_TOO_SMALL_MESSAGE,
  type NodeFlowImageGridSize,
  type NodeFlowImageGridTile,
  planNodeFlowImageGridLayout,
} from "@/lib/node-flow-image-grid";

/**
 * Provider for /flows image-tool derivatives (IM04 subset / IM06 / IM14 / IM16).
 *
 * The provider owns the local pipeline: export → upload asset → insert new image node(s).
 * The source node and the flow document are never mutated; insertions go through the existing
 * editor paths so the canvas save contract stays in one place. No generation runs are created.
 */

const DERIVATIVE_GAP = 80;

type DerivativeMedia = { id: string; url: string; width: number; height: number };

interface UploadedGridTile {
  media: DerivativeMedia;
  tile: NodeFlowImageGridTile;
}

export interface NodeFlowImageEditEditor {
  addNode: (
    type: "image",
    position?: { x: number; y: number },
    sourceIds?: string[],
    media?: { id: string; url: string; width?: number; height?: number },
    title?: string,
  ) => { id: string } | null | undefined;
  addImageNodes: (
    entries: {
      position: { x: number; y: number };
      media: { id: string; url: string; width?: number; height?: number };
      title: string;
    }[],
  ) => { id: string }[] | null;
}

export interface NodeFlowImageEditProviderProps {
  editor: NodeFlowImageEditEditor;
  document: NodeFlowDocument;
  children: ReactNode;
}

export interface NodeFlowImageEditActions {
  cropImage: (source: NodeFlowImageEditSource, rect: NormalizedCropRect) => Promise<void>;
  resizeImage: (source: NodeFlowImageEditSource, size: NodeFlowImageEditSize) => Promise<void>;
  splitImageToGrid: (source: NodeFlowImageEditSource, grid: NodeFlowImageGridSize) => Promise<void>;
}

const NodeFlowImageEditContext = createContext<NodeFlowImageEditActions | null>(null);

export function NodeFlowImageEditProvider({
  editor,
  document,
  children,
}: NodeFlowImageEditProviderProps) {
  const { t } = useTranslation("nodeFlow");
  // Actions stay stable across document churn while still reading the latest node positions.
  const documentRef = useRef(document);
  documentRef.current = document;
  const addNode = editor.addNode;
  // The page recreates the editor object on every render; bridge the batch insert through a ref so
  // the context value stays stable and unrelated canvas updates do not re-render its consumers.
  const addImageNodesRef = useRef(editor.addImageNodes);
  addImageNodesRef.current = editor.addImageNodes;
  const addImageNodes = useCallback(
    (entries: Parameters<NodeFlowImageEditEditor["addImageNodes"]>[0]) =>
      addImageNodesRef.current(entries),
    [],
  );

  const insertDerivative = useCallback(
    async (
      source: NodeFlowImageEditSource,
      kind: "crop" | "resize",
      derivative: NodeFlowImageDerivative,
    ) => {
      const fileName = nodeFlowImageDerivativeFileName(source, kind, derivative);
      const uploaded = await uploadNodeFlowImageDerivative(derivative, fileName);
      const anchor = documentRef.current.nodes.find((node) => node.id === source.nodeId);
      const anchorSize = anchor
        ? getNodeFlowNodeSize(anchor)
        : { width: source.width, height: source.height };
      const created = addNode(
        "image",
        anchor
          ? {
              x: anchor.position.x + anchorSize.width + DERIVATIVE_GAP,
              y: anchor.position.y,
            }
          : undefined,
        [],
        { id: uploaded.id, url: uploaded.url, width: uploaded.width, height: uploaded.height },
        nodeFlowImageDerivativeTitle(source, kind),
      );
      if (!created) throw new Error(t("imageTools.insertFailed"));
      toast.success(t("imageTools.added"));
    },
    [addNode, t],
  );

  const cropImage = useCallback(
    async (source: NodeFlowImageEditSource, rect: NormalizedCropRect) => {
      const derivative = await exportNodeFlowImageCrop(source, rect);
      await insertDerivative(source, "crop", derivative);
    },
    [insertDerivative],
  );

  const resizeImage = useCallback(
    async (source: NodeFlowImageEditSource, size: NodeFlowImageEditSize) => {
      const derivative = await exportNodeFlowImageResize(source, size);
      await insertDerivative(source, "resize", derivative);
    },
    [insertDerivative],
  );

  const splitImageToGrid = useCallback(
    async (source: NodeFlowImageEditSource, grid: NodeFlowImageGridSize) => {
      let tiles: Awaited<ReturnType<typeof exportNodeFlowImageGridTiles>>;
      try {
        tiles = await exportNodeFlowImageGridTiles(source, grid);
      } catch (error) {
        toast.error(
          error instanceof Error && error.message === NODE_FLOW_IMAGE_GRID_TOO_SMALL_MESSAGE
            ? t("imageTools.imageTooSmall")
            : t("imageTools.splitFailed"),
        );
        return;
      }
      try {
        // Serial uploads keep the presign/confirm flow identical to crop/resize and avoid a
        // burst of concurrent asset writes for a single user action.
        const uploaded: UploadedGridTile[] = [];
        for (const item of tiles) {
          const media = await uploadNodeFlowImageDerivative(
            item.derivative,
            nodeFlowImageGridTileFileName(source, grid, item.tile),
          );
          uploaded.push({ media, tile: item.tile });
        }
        const anchor = documentRef.current.nodes.find((node) => node.id === source.nodeId);
        const anchorSize = anchor
          ? getNodeFlowNodeSize(anchor)
          : { width: source.width, height: source.height };
        const tileSizes = uploaded.map(({ media }) =>
          getNodeFlowNodeSize(createNodeFlowNode("image", { x: 0, y: 0 }, { media })),
        );
        const positions = planNodeFlowImageGridLayout({
          anchor: {
            x: anchor?.position.x ?? 0,
            y: anchor?.position.y ?? 0,
            width: anchorSize.width,
            height: anchorSize.height,
          },
          grid,
          tileSizes,
        });
        const origin = { x: anchor?.position.x ?? 0, y: anchor?.position.y ?? 0 };
        const created = addImageNodes(
          uploaded.map(({ media, tile }, index) => ({
            position: positions[index] ?? origin,
            media,
            title: nodeFlowImageGridTileTitle(source, grid, tile),
          })),
        );
        if (!created) {
          toast.error(t("imageTools.splitFailed"));
          return;
        }
        toast.success(t("imageTools.gridAdded", { count: created.length }));
      } catch (error) {
        // Upload errors already carry localized copy; keep the generic key as the fallback.
        toast.error(error instanceof Error ? error.message : t("imageTools.splitFailed"));
      }
    },
    [addImageNodes, t],
  );

  const actions = useMemo(
    () => ({ cropImage, resizeImage, splitImageToGrid }),
    [cropImage, resizeImage, splitImageToGrid],
  );

  return (
    <NodeFlowImageEditContext.Provider value={actions}>
      {children}
    </NodeFlowImageEditContext.Provider>
  );
}

export function useNodeFlowImageEdit(): NodeFlowImageEditActions | null {
  return useContext(NodeFlowImageEditContext);
}
