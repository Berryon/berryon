// Timing for the homepage demo, kept apart from media and copy so the homepage can read it
// without loading the marketing asset manifest.

export const DEMO_DURATION = 46_000;

/** Beat timings (ms). Reorder or stretch the story here; everything else reads these. */
export const T = {
  dragStart: 300,
  drop: 1700,
  modelsOpen: 2600,
  imageScroll: 3000,
  imageScrollEnd: 4300,
  videoTab: 4800,
  videoScroll: 5100,
  videoScrollEnd: 5900,
  modelsClose: 6400,
  typeCompare: 6700,
  sendCompare: 9300,
  replyCompare: 9700,
  compareStart: 10300,
  compareDone: [12400, 13000, 13600],
  replyChoose: 13800,
  pick: 15200,
  typeKit: 16300,
  sendKit: 18400,
  replyKitStart: 18700,
  kitStart: 19000,
  kitDone: [20600, 21000, 21400, 21800, 22200],
  typeLayers: 23600,
  sendLayers: 24900,
  decomposeStart: 25200,
  decomposeDone: 27000,
  dragLayer: 27900,
  dragLayerDone: 29300,
  typeVideo: 30200,
  sendVideo: 31700,
  videoStart: 32100,
  videoDone: 35100,
  play: 35800,
  zoomOut: 41000,
  selectAll: 43200,
  end: 45000,
} as const;

/** Moments rendered to static stills (scripts/home-demo/stills.mjs). */
export const DEMO_STILLS = {
  /** Loading poster: the empty project, continuous with t = 0. */
  start: 300,
  /** The finished board, for phones and reduced motion. */
  board: T.zoomOut + 1800,
} as const;
