// Timing for the homepage demo, kept apart from media and copy so the homepage can read it
// without loading the marketing asset manifest.

export const DEMO_DURATION = 50_000;

/** Beat timings (ms). Reorder or stretch the story here; everything else reads these. */
export const T = {
  dragStart: 400,
  drop: 1900,
  modelsOpen: 3800,
  autoOff: 4500,
  pickGpt: 5000,
  scrollToNano: 5300,
  pickNano: 5700,
  scrollToFlux: 6000,
  pickFlux: 6500,
  modelsClose: 7200,
  typeCompare: 7500,
  sendCompare: 10300,
  replyCompare: 10800,
  compareStart: 11800,
  compareDone: [14400, 15200, 16000],
  pick: 17600,
  replyPick: 18300,
  typeKit: 20500,
  sendKit: 22600,
  replyKitStart: 23000,
  kitStart: 23400,
  kitDone: [25600, 26200, 26800, 27500],
  typeLayers: 29000,
  sendLayers: 30400,
  decomposeStart: 30800,
  decomposeDone: 32800,
  dragLayer: 33600,
  dragLayerDone: 35200,
  typeVideo: 36000,
  sendVideo: 37500,
  videoStart: 37900,
  videoDone: 40400,
  play: 41300,
  zoomOut: 43200,
  selectAll: 45800,
  end: 49000,
} as const;

/** Moments rendered to static stills (scripts/home-demo/stills.mjs). */
export const DEMO_STILLS = {
  /** Loading poster: the empty project, continuous with t = 0. */
  start: 300,
  /** The finished board, for phones and reduced motion. */
  board: T.zoomOut + 1600,
} as const;
