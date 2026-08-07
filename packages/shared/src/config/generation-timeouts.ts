/**
 * Generation task timeout windows shared by the API worker and the web app.
 *
 * Single source of truth so the backend cancel gate (which must authoritatively
 * enforce the running-cancel window) and the frontend cancel-button timing can
 * never drift apart.
 */

/** A running task becomes user-cancellable once it has run this long. */
export const RUNNING_TASK_CANCEL_AFTER_MS = 3 * 60 * 1000;

/** Hard deadline for APIMart image generation (submit + poll + download). */
export const APIMART_IMAGE_GENERATION_TIMEOUT_MS = 6 * 60 * 1000;

/** Hard deadline for APIMart video generation (upload + submit + poll + download). */
export const APIMART_VIDEO_GENERATION_TIMEOUT_MS = 12 * 60 * 1000;

/** Per-HTTP-request ceiling for APIMart API calls, including body reads. */
export const APIMART_REQUEST_TIMEOUT_MS = 30_000;
