import {
  AssetRecordType,
  type Editor,
  type TLImageShape,
  type TLShapeId,
  type TLVideoShape,
} from "tldraw";
import { i18n } from "@/i18n";
import { createDecomposePlaceholder } from "@/lib/decompose-canvas-task";
import { createDecomposedLayerShape } from "@/lib/decompose-client";
import { createPlaceholderShape } from "@/lib/image-assets/placeholder";
import { sanitizeMeta } from "@/lib/image-assets/sanitize";
import {
  updatePlaceholderWithImage,
  updatePlaceholderWithVideo,
} from "@/lib/image-assets/update-placeholder";
import type { HomeDemoCopy } from "../../../data/locales/home-demo";
import {
  cameraRectAt,
  DEMO_KIT_MODEL,
  DEMO_LAYERS,
  DEMO_MEDIA,
  DEMO_MODELS,
  DEMO_VIDEO_MODEL,
  DRAGGED_LAYER,
  kitMedia,
  kitX,
  kvX,
  LAYOUT,
  layerDragAt,
  PICKED,
  SCENE,
  SCENE_SHAPE,
  SHAPE,
  T,
} from "./home-demo-script";

/**
 * Brings a tldraw editor to the state the demo script describes at time `t`.
 *
 * Discrete beats (a placeholder appears, a result lands, a selection changes) run once, through
 * the same helpers the app uses when real tasks land, so the canvas shows production behavior.
 * Continuous beats (camera, a dragged layer) are recomputed every frame. Seeking backwards (the
 * live loop restarting) clears the board and replays forward, so any `t` is reachable.
 */

const id = (value: string) => value as TLShapeId;
/** Canvas area hidden by the docked Agent panel (400) and the bottom toolbars. */
const VISIBLE_INSET = { left: 400 + 48, right: 48, top: 48, bottom: 110 } as const;
/** Pixel size of the scene the layers were cut from. */
const SCENE_SIZE = { width: 1920, height: 1080 };

interface Beat {
  at: number;
  key: string;
  run: (editor: Editor, copy: HomeDemoCopy) => void;
}

function addUploadedImage(editor: Editor, copy: HomeDemoCopy) {
  const assetId = AssetRecordType.createId("home-demo-product");
  editor.createAssets([
    {
      id: assetId,
      type: "image",
      typeName: "asset",
      props: {
        name: copy.productFile,
        src: DEMO_MEDIA.product,
        w: 1024,
        h: 1024,
        mimeType: "image/webp",
        isAnimated: false,
      },
      meta: {},
    },
  ]);
  editor.createShape<TLImageShape>({
    id: id(SHAPE.product),
    type: "image",
    x: LAYOUT.product.x,
    y: LAYOUT.product.y,
    props: { assetId, w: LAYOUT.product.w, h: LAYOUT.product.h },
    meta: sanitizeMeta({ source: "uploaded", name: copy.productFile }),
  });
}

function placeholder(
  editor: Editor,
  options: {
    shape: string;
    task: string;
    modelId: string;
    modelName: string;
    name: string;
    prompt: string;
    aspectRatio: string;
    x: number;
    y: number;
    w: number;
    h: number;
    mediaType?: "image" | "video";
  },
) {
  // New results belong on the page, not inside whichever group was last entered.
  editor.setFocusedGroup(null);
  createPlaceholderShape(editor, {
    shapeId: id(options.shape),
    taskId: options.task,
    aspectRatio: options.aspectRatio,
    modelId: options.modelId,
    modelName: options.modelName,
    prompt: options.prompt,
    imageSize: "2K",
    name: options.name,
    mediaType: options.mediaType,
    displaySize: { width: options.w, height: options.h },
    position: { x: options.x, y: options.y + options.h / 2, anchorLeft: true },
  });
}

function land(editor: Editor, shape: string, url: string, width: number, height: number) {
  void updatePlaceholderWithImage(editor, shape, url, `${shape}-media`, undefined, {
    width,
    height,
  });
}

function buildBeats(): Beat[] {
  const beats: Beat[] = [{ at: T.drop, key: "product", run: addUploadedImage }];

  DEMO_MODELS.forEach((model, index) => {
    beats.push({
      at: T.compareStart + index * 120,
      key: `compare-${index}`,
      run: (editor, copy) =>
        placeholder(editor, {
          shape: SHAPE.compare(index),
          task: `home-demo-compare-${index}`,
          modelId: model.id,
          modelName: model.name,
          name: `${copy.keyVisualLabel} 0${index + 1}`,
          prompt: copy.briefCompare,
          aspectRatio: "3:4",
          x: kvX(index),
          y: LAYOUT.kv.y,
          w: LAYOUT.kv.w,
          h: LAYOUT.kv.h,
        }),
    });
    beats.push({
      at: T.compareDone[index],
      key: `compare-${index}-done`,
      run: (editor) => land(editor, SHAPE.compare(index), DEMO_MEDIA.compare[index], 900, 1200),
    });
  });
  beats.push({
    at: T.pick,
    key: "pick",
    run: (editor) => editor.select(id(SHAPE.compare(PICKED))),
  });
  beats.push({ at: T.kitStart - 200, key: "unpick", run: (editor) => editor.selectNone() });

  LAYOUT.kit.forEach((size, index) => {
    beats.push({
      at: T.kitStart + index * 120,
      key: `kit-${index}`,
      run: (editor, copy) =>
        placeholder(editor, {
          shape: SHAPE.kit(index),
          task: `home-demo-kit-${index}`,
          modelId: DEMO_KIT_MODEL.id,
          modelName: DEMO_KIT_MODEL.name,
          name: copy.kitNames[index],
          prompt: copy.briefKit,
          aspectRatio: kitMedia(copy)[index].aspectRatio,
          x: kitX(index),
          y: LAYOUT.row2,
          w: size.w,
          h: size.h,
        }),
    });
    beats.push({
      at: T.kitDone[index],
      key: `kit-${index}-done`,
      run: (editor, copy) => {
        const item = kitMedia(copy)[index];
        land(editor, SHAPE.kit(index), item.url, item.size[0], item.size[1]);
      },
    });
  });

  beats.push({
    at: T.decomposeStart,
    key: "decompose",
    run: (editor) => {
      editor.select(id(SCENE_SHAPE));
      createDecomposePlaceholder(editor, {
        id: id(SHAPE.decomposing),
        modelName: i18n.t("canvas:floatingToolbar.decompose"),
        sourceShapeId: SCENE_SHAPE,
        taskId: "home-demo-decompose",
        width: SCENE.w,
        height: SCENE.h,
      });
    },
  });
  beats.push({
    at: T.decomposeDone,
    key: "decompose-done",
    run: (editor, copy) => {
      const pending = editor.getShape(id(SHAPE.decomposing));
      if (!pending) return;
      const pos = { x: pending.x, y: pending.y };
      const pageId = editor.getCurrentPageId();
      editor.deleteShapes([pending.id]);
      // Same path as a finished decompose task: one shape per layer, then a group.
      const ids = DEMO_LAYERS.map((layer, index) => {
        const [left, top, right, bottom] = layer.box;
        const bbox = {
          x: left / 1000,
          y: top / 1000,
          w: (right - left) / 1000,
          h: (bottom - top) / 1000,
        };
        const type = index === 0 ? "background" : "subject";
        return createDecomposedLayerShape(
          editor,
          { type, r2Url: DEMO_MEDIA.layer(index), index, bbox },
          pos,
          SCENE.w,
          SCENE.h,
          SCENE_SHAPE,
          {
            layerType: type,
            layerIndex: index,
            bbox,
            name: copy.layerNames[layer.key],
            canvasSize: SCENE_SIZE,
          },
          SCENE_SIZE,
          { shapeId: id(SHAPE.layer(layer.key)), pageId, taskId: "home-demo-decompose" },
        );
      });
      editor.createShape({
        id: id(SHAPE.layerGroup),
        type: "group",
        parentId: pageId,
        x: pos.x,
        y: pos.y,
        meta: sanitizeMeta({ name: copy.kitNames[4], decompositionSourceId: SCENE_SHAPE }),
      });
      editor.reparentShapes(ids, id(SHAPE.layerGroup));
      editor.select(id(SHAPE.layerGroup));
    },
  });
  beats.push({
    at: T.dragLayer,
    key: "grab-layer",
    run: (editor) => editor.select(id(SHAPE.layer(DRAGGED_LAYER))),
  });
  beats.push({
    at: T.dragLayerDone + 500,
    key: "drop-layer",
    run: (editor) => editor.selectNone(),
  });

  beats.push({
    at: T.videoStart,
    key: "video",
    run: (editor, copy) =>
      placeholder(editor, {
        shape: SHAPE.video,
        task: "home-demo-video",
        modelId: DEMO_VIDEO_MODEL.id,
        modelName: DEMO_VIDEO_MODEL.name,
        name: copy.videoName,
        prompt: copy.briefVideo,
        aspectRatio: "16:9",
        mediaType: "video",
        x: LAYOUT.video.x,
        y: LAYOUT.video.y,
        w: LAYOUT.video.w,
        h: LAYOUT.video.h,
      }),
  });
  beats.push({
    at: T.videoDone,
    key: "video-done",
    run: (editor) =>
      updatePlaceholderWithVideo(
        editor,
        SHAPE.video,
        DEMO_MEDIA.video,
        "home-demo-video",
        undefined,
        { width: 1280, height: 720 },
      ),
  });
  beats.push({
    at: T.selectAll,
    key: "select-all",
    run: (editor) => editor.select(...editor.getCurrentPageShapesSorted().map((shape) => shape.id)),
  });

  return beats.sort((a, b) => a.at - b.at);
}

const BEATS = buildBeats();

interface DemoCanvasState {
  applied: Set<string>;
  lastT: number;
  layerBase?: { x: number; y: number };
}
const states = new WeakMap<Editor, DemoCanvasState>();

export function resetDemoCanvas(editor: Editor) {
  editor.run(
    () => {
      editor.selectNone();
      editor.deleteShapes([...editor.getCurrentPageShapeIds()]);
      editor.deleteAssets(editor.getAssets().map((asset) => asset.id));
    },
    { history: "ignore", ignoreShapeLock: true },
  );
  states.set(editor, { applied: new Set(), lastT: 0 });
}

export function applyDemoCanvasAt(editor: Editor, copy: HomeDemoCopy, t: number) {
  let state = states.get(editor);
  if (!state || t < state.lastT) {
    resetDemoCanvas(editor);
    state = states.get(editor) as DemoCanvasState;
  }
  state.lastT = t;

  editor.run(
    () => {
      for (const beat of BEATS) {
        if (beat.at > t) break;
        if (state.applied.has(beat.key)) continue;
        state.applied.add(beat.key);
        beat.run(editor, copy);
      }

      const layer = editor.getShape(id(SHAPE.layer(DRAGGED_LAYER)));
      if (layer) {
        state.layerBase ??= { x: layer.x, y: layer.y };
        const { dx, dy } = layerDragAt(t);
        editor.updateShape({
          id: layer.id,
          type: layer.type,
          x: state.layerBase.x + dx,
          y: state.layerBase.y + dy,
        });
      } else {
        state.layerBase = undefined;
      }
    },
    { history: "ignore" },
  );

  // Frame the script's rectangle inside the canvas area the Agent panel and rail leave free.
  // Use the container's own CSS size: screen bounds would include any outer transform (the
  // homepage scales the stage), and tldraw only refreshes them on resize.
  const container = editor.getContainer();
  const width = container.offsetWidth;
  const height = container.offsetHeight;
  if (width > 0 && height > 0) {
    const free = {
      x: VISIBLE_INSET.left,
      y: VISIBLE_INSET.top,
      w: width - VISIBLE_INSET.left - VISIBLE_INSET.right,
      h: height - VISIBLE_INSET.top - VISIBLE_INSET.bottom,
    };
    const rect = cameraRectAt(t);
    const z = Math.min(free.w / rect.w, free.h / rect.h);
    editor.setCamera(
      {
        x: -(rect.x + rect.w / 2) + (free.x + free.w / 2) / z,
        y: -(rect.y + rect.h / 2) + (free.y + free.h / 2) / z,
        z,
      },
      { force: true },
    );
  }
}

/** The finished video card, which replaces the video placeholder under a new shape ID. */
export function findDemoVideoShape(editor: Editor) {
  return editor
    .getCurrentPageShapes()
    .find((shape): shape is TLVideoShape => shape.type === "video");
}
