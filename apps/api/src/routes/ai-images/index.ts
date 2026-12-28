/**
 * AI Images Routes
 * Combines generate, inpaint, remove-background, upload, presign, upscale, video, and history routes
 */

import { Hono } from "hono";
import angleRoute from "./angle";
import decomposeRoute from "./decompose";
import editVideoRoute from "./edit-video";
import expandRoute from "./expand";
import extractTextRoute from "./extract-text";
import generateRoute from "./generate";
import historyRoute from "./history";
import inpaintRoute from "./inpaint";
import mockupSurfaceRoute from "./mockup-surface";
import presignRoute from "./presign";
import recognizePointRoute from "./recognize-point";
import removeBackgroundRoute from "./remove-background";
import uploadRoute from "./upload";
import upscaleRoute from "./upscale";
import vectorizeRoute from "./vectorize";
import videoRoute from "./video";

const aiImagesRoute = new Hono()
  .route("/generate", generateRoute)
  .route("/inpaint", inpaintRoute)
  .route("/upscale", upscaleRoute)
  .route("/angle", angleRoute)
  .route("/expand", expandRoute)
  .route("/decompose", decomposeRoute)
  .route("/remove-background", removeBackgroundRoute)
  .route("/vectorize", vectorizeRoute)
  .route("/recognize-point", recognizePointRoute)
  .route("/extract-text", extractTextRoute)
  .route("/mockup-surface", mockupSurfaceRoute)
  .route("/video", videoRoute)
  .route("/edit-video", editVideoRoute)
  .route("/upload", uploadRoute)
  .route("/presign", presignRoute)
  .route("/", historyRoute);

export default aiImagesRoute;
