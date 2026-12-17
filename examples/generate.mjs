import { writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import {
  createNodeFlowDocument,
  nodeFlowDocumentSchema,
} from "../packages/shared/src/schemas/node-flow.ts";

const requireWeb = createRequire(new URL("../apps/web/package.json", import.meta.url));
const { createTLStore, defaultShapeUtils, getSnapshot, toRichText } = requireWeb("tldraw");
const media = "https://example.invalid/examples/media/";
function save(id, doc) {
  writeFileSync(
    new URL(`./projects/${id}.json`, import.meta.url),
    `${JSON.stringify(doc, null, 2)}\n`,
  );
}
function poster(id, color, title, kicker, sub, tag, foot) {
  const store = createTLStore({ shapeUtils: defaultShapeUtils });
  store.ensureStoreIsUsable();
  function shape(type, n, x, y, props, meta = {}) {
    store.put([
      {
        id: `shape:${id}-${n}`,
        typeName: "shape",
        type,
        x,
        y,
        rotation: 0,
        index: `a${n}`,
        parentId: "page:page",
        isLocked: false,
        opacity: 1,
        props,
        meta,
      },
    ]);
  }
  const assetId = `asset:${id}`;
  store.put([
    {
      typeName: "asset",
      id: assetId,
      type: "image",
      meta: {},
      props: {
        name: id,
        src: `${media + id}.webp`,
        w: 1600,
        h: 1000,
        mimeType: "image/webp",
        isAnimated: false,
      },
    },
  ]);
  shape(
    "image",
    1,
    0,
    0,
    {
      assetId,
      w: 1600,
      h: 1000,
      altText: id,
      flipX: false,
      flipY: false,
      crop: null,
      playing: true,
      url: "",
    },
    { source: "uploaded", name: "Background" },
  );
  const rows = [
    [kicker, 82, 72, 23, 600, 4],
    [title, 70, 240, 177, 600, -9],
    [sub, 83, 465, 34, 400, 0],
    [tag, 83, 535, 25, 500, 2],
    [foot, 84, 892, 24, 600, 2],
  ];
  rows.forEach(([text, x, y, fontSize, fontWeight, letterSpacing], i) => {
    shape(
      "text",
      i + 2,
      x,
      y,
      {
        font: "sans",
        color: "black",
        size: "m",
        textAlign: "start",
        scale: 1,
        w: 740,
        autoSize: false,
        richText: toRichText(text),
      },
      {
        textLayout: {
          color: i === 4 && id === "coffee" ? "#fff1cd" : color,
          fontId: "inter",
          fontSize,
          fontWeight,
          letterSpacing,
          noWrap: false,
        },
      },
    );
  });
  const snapshot = getSnapshot(store);
  const versions = snapshot.document.schema.sequences;
  const binding = versions["com.tldraw.binding.arrow"];
  delete versions["com.tldraw.binding.arrow"];
  for (const name of ["vector-box", "svg", "mockup", "script", "storyboard-table", "sticky-note"])
    versions[`com.tldraw.shape.${name}`] = 0;
  versions["com.tldraw.binding.arrow"] = binding;
  snapshot.session.pageStates[0].camera = { x: 100, y: 120, z: 0.51 };
  save(id, snapshot);
}
poster(
  "serum",
  "#283819",
  "Sola",
  "01   /   BOTANICALS",
  "Skin in balance.",
  "DAILY RENEWAL OIL",
  "30 ml     •     1 fl oz",
);
poster(
  "coffee",
  "#31211d",
  "Marea",
  "02   /   ROASTERY",
  "First light. First cup.",
  "SINGLE ORIGIN    •    PERU",
  "WHOLE BEAN    /    250 G",
);
function film(id, brief, titles, captions, prompts) {
  const asset = id === "campaign" ? "serum" : id;
  const d = createNodeFlowDocument();
  d.viewportInitialized = false;
  function node(key, type, title, x, y, extra = {}) {
    return {
      id: key,
      type,
      title,
      position: { x, y },
      media: null,
      draft: { prompt: "", count: 1 },
      origin: null,
      ...extra,
    };
  }
  d.nodes = [
    node("brief", "text", "01  /  Creative brief", 0, 183, { text: brief }),
    node("keyframe", "image", "02  /  Key visual", 420, 156, {
      media: { id: `${id}-still`, url: `${media + asset}.webp`, width: 1600, height: 1000 },
      draft: {
        prompt:
          id === "orbit"
            ? "Frame the planet on the right, with the rings sweeping diagonally across the foreground."
            : "Place the bottle on the right against an ivory background with soft leaf shadows.",
        count: 1,
        image: { model: "nano-banana-2", imageSize: "1K", aspectRatio: "16:9" },
      },
    }),
    ...titles.map((title, i) =>
      node(`clip${i}`, "video", title, 845, i * 370, {
        media: {
          id: `${id}-${i}`,
          url: `${media + asset}-${i + 1}.mp4`,
          width: 960,
          height: 540,
          duration: 3,
        },
        draft: {
          prompt: prompts[i],
          count: 1,
          video: { model: "kling-v3-pro", mode: "first-frame", duration: 5, aspectRatio: "16:9" },
        },
      }),
    ),
  ];
  d.edges = [
    ["brief", "keyframe"],
    ["keyframe", "clip0"],
    ["keyframe", "clip1"],
  ].map(([source, target], i) => ({ id: `edge${i}`, source, target }));
  d.timeline = {
    shots: captions.map((narration, i) => ({
      nodeId: `clip${i}`,
      trimStart: 0,
      trimEnd: 3,
      narration,
      shotSize: i ? "close-up" : "wide",
    })),
    transition: "cut",
    audio: { musicTrack: id === "orbit" ? "night-air" : "soft-pulse" },
    exportQuality: "720p",
  };
  save(id, nodeFlowDocumentSchema.parse(d));
}
film(
  "orbit",
  "Follow a ringed planet at sunrise. Warm copper light, deep blue sky and a pale moon.",
  ["03  /  Wide orbit", "04  /  Close pass"],
  ["Beyond the last light.", "A new world rises."],
  ["Push in slowly toward the ringed planet.", "Glide over the rings as the moon passes overhead."],
);
film(
  "campaign",
  "Create a six-second botanical skincare film. Introduce the glass bottle in warm morning light, then reveal the label.",
  ["03  /  Product reveal", "04  /  Label detail"],
  ["A little morning light.", "Sola  /  Daily Renewal Oil"],
  [
    "Move in as palm shadows sweep over the bottle.",
    "Track the gold collar down to the cream paper label.",
  ],
);
process.exit(0);
