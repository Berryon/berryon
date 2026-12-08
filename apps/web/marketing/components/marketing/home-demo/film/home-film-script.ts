import type { HomeFilmCopy } from "../../../../data/locales/home-film";
import { easeInOut, progress } from "../home-demo-script";

/**
 * The introducing film: the homepage demo script, re-timed and shot with a camera.
 *
 * Film time `f` (ms) maps onto demo time `t`; the demo holds still while title cards or the
 * self-host scene are on screen. The camera moves the app frame over a paper background;
 * captions sit in the space the camera leaves free. Everything is a pure function of `f`.
 */

export const FILM_SIZE = { width: 1920, height: 1080 } as const;
export const FILM_DURATION = 66_000;

/** Demo time at the moment the board starts its final pull-back (demo `T.zoomOut`). */
const DEMO_HOLD = 43_200;

const SEG = {
  demoStart: 4_200,
  holdStart: 4_200 + DEMO_HOLD,
  resume: 55_000,
  endCard: 60_600,
} as const;

/** Demo time shown at film time `f`. */
export function demoTimeAt(f: number) {
  if (f < SEG.demoStart) return 0;
  if (f < SEG.holdStart) return f - SEG.demoStart;
  if (f < SEG.resume) return DEMO_HOLD;
  return DEMO_HOLD + Math.min(f, SEG.endCard) - SEG.resume;
}

// ---------------------------------------------------------------------------------------------
// Camera on the app frame. Offsets are from the frame-centred position, in film pixels.

export interface Shot {
  scale: number;
  x: number;
  y: number;
  /** Tilt back, in degrees. */
  tilt: number;
  blur: number;
  /** Opacity of the app frame; low values push it into the background. */
  presence: number;
}

interface CameraKey extends Shot {
  at: number;
  move: number;
}

const key = (at: number, move: number, shot: Partial<Shot> & Pick<Shot, "scale">): CameraKey => ({
  at,
  move,
  x: 0,
  y: 0,
  tilt: 0,
  blur: 0,
  presence: 1,
  ...shot,
});

// Captions only ever sit on paper. With the frame's on-screen box at
//   left = 960 + x - 640·scale, right = 960 + x + 640·scale, top = 540 + y - 380·scale,
// a left caption needs left >= 780, a right caption right <= 1140, a top caption top >= 290.
const CAMERA: CameraKey[] = [
  // Title cards play over paper; the frame waits low and blurred, then rises into place.
  key(0, 0, { scale: 0.9, y: 360, tilt: 40, blur: 18, presence: 0.3 }),
  key(4_300, 0, { scale: 0.9, y: 360, tilt: 40, blur: 18, presence: 0.3 }),
  key(6_000, 1_700, { scale: 1.22 }),
  // Model preferences popover, right of the frame; held left so the brief can sit on the right.
  key(8_400, 1_200, { scale: 1.5, x: -800, y: -200 }),
  // "One brief." on the right; the composer.
  key(11_400, 900, { scale: 1.5, x: -800, y: -300 }),
  // "Three models." above; the canvas row.
  key(16_000, 1_000, { scale: 1.25, x: 250, y: 235 }),
  // "Pick one." / "The whole launch kit." on the left.
  key(21_500, 900, { scale: 1.05, x: 500 }),
  key(32_000, 5_000, { scale: 1.08, x: 520, y: 20 }),
  // "Every layer, separate." above.
  key(34_700, 1_000, { scale: 1.2, x: 240, y: 215 }),
  // "Then it moves." on the left.
  key(41_900, 1_000, { scale: 1.05, x: 500 }),
  // Self-host scene: the board steps back behind the terminal.
  key(49_700, 900, { scale: 1, x: 520, y: 40, blur: 14, presence: 0.35 }),
  // "One canvas." above; the board pulls back.
  key(55_300, 1_000, { scale: 1.15, y: 195 }),
  // End card.
  key(61_200, 1_400, { scale: 0.95, y: 430, tilt: 30, blur: 18, presence: 0.18 }),
];

export function shotAt(f: number): Shot {
  let shot: Shot = CAMERA[0];
  for (const next of CAMERA) {
    if (f < next.at - next.move) break;
    const k = easeInOut(next.move ? progress(f, next.at - next.move, next.at) : 1);
    shot = {
      scale: shot.scale + (next.scale - shot.scale) * k,
      x: shot.x + (next.x - shot.x) * k,
      y: shot.y + (next.y - shot.y) * k,
      tilt: shot.tilt + (next.tilt - shot.tilt) * k,
      blur: shot.blur + (next.blur - shot.blur) * k,
      presence: shot.presence + (next.presence - shot.presence) * k,
    };
  }
  return shot;
}

// ---------------------------------------------------------------------------------------------
// Captions

export type CaptionPlace = "left" | "right" | "top" | "center";

export interface CaptionCue {
  id: keyof Pick<
    HomeFilmCopy,
    "brief" | "compare" | "pick" | "kit" | "layers" | "motion" | "selfHost" | "canvas"
  >;
  from: number;
  to: number;
  place: CaptionPlace;
}

export const CAPTIONS: CaptionCue[] = [
  { id: "brief", from: 11_500, to: 14_800, place: "right" },
  { id: "compare", from: 16_100, to: 20_600, place: "top" },
  { id: "pick", from: 21_600, to: 24_000, place: "left" },
  { id: "kit", from: 27_000, to: 32_800, place: "left" },
  { id: "layers", from: 34_800, to: 39_800, place: "top" },
  { id: "motion", from: 42_000, to: 49_300, place: "left" },
  { id: "selfHost", from: 49_900, to: 54_800, place: "left" },
  { id: "canvas", from: 55_400, to: 60_300, place: "top" },
];

export const INTRO = {
  lead: { from: 500, to: 3_300 },
  target: { from: 1_400, to: 3_300 },
  logo: { from: 3_200, to: 4_500 },
} as const;

export const TERMINAL = { from: 49_800, to: 54_900, typeFrom: 50_300, typeTo: 53_600 } as const;
export const END_CARD = { from: SEG.endCard, to: FILM_DURATION } as const;

const IN = 550;
const OUT = 420;

/** Entrance/exit envelope for a timed element: 0 hidden, 1 settled; `phase` tells which side. */
export function cueAt(f: number, from: number, to: number) {
  if (f < from || f > to) return { visible: false, k: 0, phase: "out" as const };
  if (f < from + IN)
    return { visible: true, k: easeInOut(progress(f, from, from + IN)), phase: "in" as const };
  if (f > to - OUT)
    return { visible: true, k: easeInOut(1 - progress(f, to - OUT, to)), phase: "out" as const };
  return { visible: true, k: 1, phase: "hold" as const };
}
