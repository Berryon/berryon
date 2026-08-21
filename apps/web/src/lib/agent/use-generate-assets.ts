/**
 * useGenerateAssets
 * 1. Calls /api/agent/extract-assets to get asset list from script (Claude)
 * 2. Creates placeholder image shapes for each asset
 * 3. Calls /api/ai-images/generate for each asset to produce images
 * 4. Replaces placeholders with real images
 */

import { env } from "@/env";
import { api } from "@/lib/api";
import { requestCanvasSave } from "@/lib/canvas-events";
import { generationCommandHeaders } from "@/lib/generation-ticket";
import {
  createPlaceholderShape,
  getPlaceholderDimensions,
  removePlaceholderShape,
  updatePlaceholderWithImage,
} from "@/lib/image-assets";
import { useAIStore } from "@/stores/use-ai-store";
import { getAssetStyle } from "@repo/shared";
import { useCallback, useState } from "react";
import { type TLShapeId, useEditor } from "tldraw";

interface GenerateAssetsParams {
  scriptShapeId?: string;
  scriptContent: string;
  scriptTitle?: string;
}

type AssetItem = { name: string; category: string; prompt: string };

const ASPECT_RATIO = "1:1" as const;
const IMAGE_SIZE = "1K" as const;
const GAP = 20;
const GRID_COLS = 4;

export function useGenerateAssets() {
  const editor = useEditor();
  const projectId = useAIStore((s) => s.projectId);
  const assetStyleId = useAIStore((s) => s.assetStyleId);
  const [isGenerating, setIsGenerating] = useState(false);

  const generate = useCallback(
    async (params: GenerateAssetsParams) => {
      if (!projectId || isGenerating) return;
      setIsGenerating(true);

      // Calculate origin: right of script shape, or viewport center
      let originX: number;
      let originY: number;
      const { width: pw, height: ph } = getPlaceholderDimensions(ASPECT_RATIO);

      if (params.scriptShapeId) {
        const scriptShape = editor.getShape(params.scriptShapeId as TLShapeId);
        if (scriptShape) {
          const props = scriptShape.props as { w?: number };
          originX = scriptShape.x + (props.w ?? 400) + 40;
          originY = scriptShape.y;
        } else {
          const vp = editor.getViewportPageBounds();
          originX = vp.x + vp.w / 2 - (GRID_COLS * (pw + GAP)) / 2;
          originY = vp.y + vp.h / 2 - ph / 2;
        }
      } else {
        const vp = editor.getViewportPageBounds();
        originX = vp.x + vp.w / 2 - (GRID_COLS * (pw + GAP)) / 2;
        originY = vp.y + vp.h / 2 - ph / 2;
      }

      // Step 1: Extract assets from script via Claude
      let assets: AssetItem[];
      try {
        const response = await fetch(`${env.VITE_API_URL}/api/agent/extract-assets`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          credentials: "include",
          body: JSON.stringify({ projectId, styleId: assetStyleId, ...params }),
        });
        if (!response.ok) throw new Error(`HTTP ${response.status}`);
        const json = await response.json();
        if (!json.success || !json.data?.assets) {
          throw new Error(json.error?.message || "Failed to extract assets");
        }
        assets = json.data.assets;
      } catch (err) {
        console.error("[useGenerateAssets] extract failed:", err);
        setIsGenerating(false);
        return;
      }

      if (assets.length === 0) {
        setIsGenerating(false);
        return;
      }

      // Step 2: Create placeholders in grid layout
      const placeholders: { shapeId: string; asset: AssetItem }[] = [];
      for (let i = 0; i < assets.length; i++) {
        const col = i % GRID_COLS;
        const row = Math.floor(i / GRID_COLS);
        const shapeId = createPlaceholderShape(editor, {
          taskId: `asset-${Date.now()}-${i}`,
          aspectRatio: ASPECT_RATIO,
          modelId: "asset-generator",
          modelName: `素材: ${assets[i].name}`,
          prompt: assets[i].prompt,
          imageSize: IMAGE_SIZE,
          position: {
            x: originX + col * (pw + GAP),
            y: originY + row * (ph + GAP) + ph / 2,
            anchorLeft: true,
          },
        });
        placeholders.push({ shapeId, asset: assets[i] });
      }
      requestCanvasSave();

      // Step 3: Generate images for each asset concurrently
      const styleConfig = getAssetStyle(assetStyleId);
      const imageModel = styleConfig?.defaultModel ?? "nano-banana-2";
      const generateOne = async (ph: { shapeId: string; asset: AssetItem }) => {
        try {
          const body = {
            projectId: projectId!,
            prompt: ph.asset.prompt,
            model: imageModel,
            aspectRatio: ASPECT_RATIO,
            imageSize: IMAGE_SIZE,
            numberOfImages: 1,
          };
          const response = await api.api["ai-images"].generate.$post(
            { json: body },
            { headers: await generationCommandHeaders("image-generate", body) },
          );
          const json = await response.json();
          if (!json.success) throw new Error("Generation failed");
          // eslint-disable-next-line @typescript-eslint/no-explicit-any
          const data = json.data as any;
          const imageUrl: string = "images" in data ? data.images[0].r2Url : data.image.r2Url;
          const imageId: string = "images" in data ? data.images[0].id : data.image.id;

          await updatePlaceholderWithImage(editor, ph.shapeId, imageUrl, imageId);
        } catch (err) {
          console.error(`[useGenerateAssets] failed for ${ph.asset.name}:`, err);
          removePlaceholderShape(editor, ph.shapeId);
        }
      };

      try {
        await Promise.all(placeholders.map(generateOne));
      } finally {
        requestCanvasSave();
        setIsGenerating(false);
      }
    },
    [editor, projectId, isGenerating, assetStyleId],
  );

  return { generate, isGenerating };
}
