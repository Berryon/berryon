import type { NodeFlowDocument } from "@repo/shared";
import {
  createContext,
  type ReactNode,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
} from "react";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";
import { uploadReferenceImageFile } from "@/components/canvas/reference-image-upload";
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
import { getNodeFlowRatioSize } from "@/lib/node-flow-node-size";
import { findFreeNodeFlowPosition, placeBesideNodeFlowNode } from "@/lib/node-flow-placement";
import { insertNodeFlowReferenceImages } from "@/lib/node-flow-reference-insert";
import { getNodeFlowResultGeometry } from "@/lib/node-flow-result-preview";

/**
 * Provider for /flows image-tool derivatives (IM04 subset / IM06 / IM14 / IM16).
 *
 * The provider owns the local pipeline: export → upload asset → insert new image node(s).
 * The source node and the flow document are never mutated; insertions go through the existing
 * editor paths so the canvas save contract stays in one place. No generation runs are created.
 */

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
  commit: (update: (document: NodeFlowDocument) => NodeFlowDocument) => boolean;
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
  uploadReferences: (projectId: string, nodeId: string) => void;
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

  const commitRef = useRef(editor.commit);
  commitRef.current = editor.commit;
  const mountedRef = useRef(true);
  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  const uploadReferences = useCallback(
    (projectId: string, nodeId: string) => {
      const input = window.document.createElement("input");
      input.type = "file";
      input.accept = "image/*";
      input.multiple = true;
      input.onchange = async () => {
        const files = [...(input.files ?? [])];
        if (!files.length) return;
        const progress = toast.loading(t("assets.uploading"));
        try {
          const images = await Promise.all(
            files.map(async (file) => {
              const uploaded = await uploadReferenceImageFile({ projectId, file });
              return {
                title: file.name.replace(/\.[^.]+$/, ""),
                media: {
                  id: uploaded.id,
                  url: uploaded.r2Url,
                  width: uploaded.width,
                  height: uploaded.height,
                },
              };
            }),
          );
          if (!mountedRef.current) return;
          const accepted = commitRef.current((current) =>
            insertNodeFlowReferenceImages(current, nodeId, images),
          );
          if (!accepted) toast.error(t("assets.uploadNotApplied"));
        } catch (error) {
          if (mountedRef.current)
            toast.error(error instanceof Error ? error.message : t("assets.uploadFailed"));
        } finally {
          toast.dismiss(progress);
        }
      };
      input.click();
    },
    [t],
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
      const size = getNodeFlowRatioSize(uploaded);
      const created = addNode(
        "image",
        anchor && size
          ? placeBesideNodeFlowNode(documentRef.current.nodes, anchor, size)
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
        if (!anchor || anchor.media?.url !== source.url) {
          toast.error(t("imageTools.splitFailed"));
          return;
        }
        const tileSizes = uploaded.map(({ media }) => {
          const tile = createNodeFlowNode("image", { x: 0, y: 0 }, { media });
          return getNodeFlowResultGeometry(tile, media).size ?? getNodeFlowNodeSize(tile);
        });
        const planned = planNodeFlowImageGridLayout({
          anchor: { ...anchor.position, ...getNodeFlowNodeSize(anchor) },
          grid,
          tileSizes,
          gap: 48,
        });
        const { x, y } = planned[0] ?? anchor.position;
        const right = Math.max(...planned.map((point, index) => point.x + tileSizes[index]!.width));
        const bottom = Math.max(
          ...planned.map((point, index) => point.y + tileSizes[index]!.height),
        );
        const free = findFreeNodeFlowPosition(documentRef.current.nodes, {
          x,
          y,
          width: right - x,
          height: bottom - y,
        });
        const positions = planned.map((point) => ({ x: point.x, y: point.y + free.y - y }));
        const created = addImageNodes(
          uploaded.map(({ media, tile }, index) => ({
            position: positions[index] ?? anchor.position,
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
    () => ({ cropImage, resizeImage, splitImageToGrid, uploadReferences }),
    [cropImage, resizeImage, splitImageToGrid, uploadReferences],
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
