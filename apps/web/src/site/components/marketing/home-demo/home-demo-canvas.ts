import {
  AssetRecordType,
  type Editor,
  type TLImageShape,
  type TLShapeId,
  type TLVideoShape,
} from "tldraw";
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
  DEMO_LAYER_MODEL,
  DEMO_MEDIA,
  DEMO_MODELS,
  DEMO_VIDEO_MODEL,
  LAYOUT,
  layerDragAt,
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
/** Canvas area hidden by the docked Agent panel (400), the rail and the navigation bar. */
const VISIBLE_INSET = { left: 400 + 96, right: 40, top: 40, bottom: 80 } as const;
const column = (index: number) => (index + 1) * (LAYOUT.tile + LAYOUT.gap);
const lookX = (index: number) => column(0) + index * (LAYOUT.look.w + 32);
const SCENE_X = lookX(3);
const SCENE_SIZE = { width: 1376, height: 768 };
const LAYERS = [
  { key: "desk", type: "background", src: DEMO_MEDIA.layers.desk },
  { key: "notebook", type: "subject", src: DEMO_MEDIA.layers.notebook },
  { key: "espresso", type: "subject", src: DEMO_MEDIA.layers.espresso },
  { key: "player", type: "subject", src: DEMO_MEDIA.layers.player },
  { key: "mono", type: "subject", src: DEMO_MEDIA.layers.mono },
] as const;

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
    x: 0,
    y: 0,
    props: { assetId, w: LAYOUT.tile, h: LAYOUT.tile },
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
          name: model.name,
          prompt: copy.briefCompare,
          aspectRatio: "1:1",
          x: column(index),
          y: 0,
          w: LAYOUT.tile,
          h: LAYOUT.tile,
        }),
    });
    beats.push({
      at: T.compareDone[index],
      key: `compare-${index}-done`,
      run: (editor) => land(editor, SHAPE.compare(index), DEMO_MEDIA.compare[index], 1024, 1024),
    });
  });
  beats.push({ at: T.pick, key: "pick", run: (editor) => editor.select(id(SHAPE.compare(1))) });
  beats.push({ at: T.kitStart - 200, key: "unpick", run: (editor) => editor.selectNone() });

  for (let index = 0; index < 3; index++) {
    beats.push({
      at: T.kitStart + index * 120,
      key: `look-${index}`,
      run: (editor, copy) =>
        placeholder(editor, {
          shape: SHAPE.look(index),
          task: `home-demo-look-${index}`,
          modelId: DEMO_MODELS[1].id,
          modelName: DEMO_MODELS[1].name,
          name: copy.lookNames[index],
          prompt: copy.briefKit,
          aspectRatio: "3:4",
          x: lookX(index),
          y: LAYOUT.row2,
          w: LAYOUT.look.w,
          h: LAYOUT.look.h,
        }),
    });
    beats.push({
      at: T.kitDone[index],
      key: `look-${index}-done`,
      run: (editor) => land(editor, SHAPE.look(index), DEMO_MEDIA.looks[index], 896, 1200),
    });
  }
  beats.push({
    at: T.kitStart + 360,
    key: "scene",
    run: (editor, copy) =>
      placeholder(editor, {
        shape: SHAPE.scene,
        task: "home-demo-scene",
        modelId: DEMO_MODELS[1].id,
        modelName: DEMO_MODELS[1].name,
        name: copy.sceneName,
        prompt: copy.briefKit,
        aspectRatio: "16:9",
        x: SCENE_X,
        y: LAYOUT.row2,
        w: LAYOUT.scene.w,
        h: LAYOUT.scene.h,
      }),
  });
  beats.push({
    at: T.kitDone[3],
    key: "scene-done",
    run: (editor) =>
      land(editor, SHAPE.scene, DEMO_MEDIA.scene, SCENE_SIZE.width, SCENE_SIZE.height),
  });

  beats.push({
    at: T.decomposeStart,
    key: "decompose",
    run: (editor) => {
      editor.select(id(SHAPE.scene));
      createDecomposePlaceholder(editor, {
        id: id(SHAPE.decomposing),
        modelName: DEMO_LAYER_MODEL,
        sourceShapeId: SHAPE.scene,
        taskId: "home-demo-decompose",
        width: LAYOUT.scene.w,
        height: LAYOUT.scene.h,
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
      const ids = LAYERS.map((layer, index) =>
        createDecomposedLayerShape(
          editor,
          {
            type: layer.type,
            r2Url: layer.src,
            index,
            bbox: { x: 0, y: 0, w: 1, h: 1 },
          },
          pos,
          LAYOUT.scene.w,
          LAYOUT.scene.h,
          SHAPE.scene,
          {
            layerType: layer.type,
            layerIndex: index,
            bbox: { x: 0, y: 0, w: 1, h: 1 },
            name: copy.layerNames[layer.key],
            canvasSize: SCENE_SIZE,
          },
          SCENE_SIZE,
          { shapeId: id(SHAPE.layer(layer.key)), pageId, taskId: "home-demo-decompose" },
        ),
      );
      editor.createShape({
        id: id(SHAPE.layerGroup),
        type: "group",
        parentId: pageId,
        x: pos.x,
        y: pos.y,
        meta: sanitizeMeta({ name: copy.sceneName, decompositionSourceId: SHAPE.scene }),
      });
      editor.reparentShapes(ids, id(SHAPE.layerGroup));
      editor.select(id(SHAPE.layerGroup));
    },
  });
  beats.push({
    at: T.dragLayer,
    key: "grab-layer",
    run: (editor) => editor.select(id(SHAPE.layer("espresso"))),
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
        {
          width: 1920,
          height: 1080,
        },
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

      const layer = editor.getShape(id(SHAPE.layer("espresso")));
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
