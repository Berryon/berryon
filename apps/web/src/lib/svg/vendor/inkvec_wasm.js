/** biome-ignore-all lint: generated wasm-bindgen glue from logolabs/inkvec@v0.3.1 (Apache-2.0) */
// @ts-nocheck
/* @ts-self-types="./inkvec_wasm.d.ts" */
// Keep the public API together and share live WASM bindings with the generated runtime.
import {
  getArrayF32FromWasm0,
  getArrayU8FromWasm0,
  getArrayU32FromWasm0,
  getStringFromWasm0,
  IntakeFinalization,
  passArray8ToWasm0,
  passArrayF32ToWasm0,
  passStringToWasm0,
  takeFromExternrefTable0,
  WASM_VECTOR_LEN,
  wasm,
} from "./inkvec_wasm_runtime.js";

export { default, initSync } from "./inkvec_wasm_runtime.js";

/**
 * A decoded raster, prepared for tracing and held across a denoiser round trip.
 *
 * [`prepare`] makes one, [`Intake::trace`] finishes the job, and in between the denoiser
 * exports hand the tensor out to the page's ONNX Runtime Web session and take its answer
 * back. With no denoising in between, `prepare(...).trace()` is exactly what [`trace`] does
 * — the same call, because [`trace`] *is* that pair.
 *
 * JavaScript owns it and must release it: `free()` after the last [`Intake::trace`], or
 * [`Intake::trace_once`] instead of that last trace, which consumes the intake and leaves
 * nothing to free. Not both -- `free()` on an intake `traceOnce` already took is a free of
 * a null pointer.
 */
export class Intake {
  static __wrap(ptr) {
    const obj = Object.create(Intake.prototype);
    obj.__wbg_ptr = ptr;
    IntakeFinalization.register(obj, obj.__wbg_ptr, obj);
    return obj;
  }
  __destroy_into_raw() {
    const ptr = this.__wbg_ptr;
    this.__wbg_ptr = 0;
    IntakeFinalization.unregister(this);
    return ptr;
  }
  free() {
    const ptr = this.__destroy_into_raw();
    wasm.__wbg_intake_free(ptr, 0);
  }
  /**
   * The tensor the denoiser network takes: composited onto white, planar, edge-padded.
   *
   * This is `inkvec_restore::network_input`, the same preparation the command line's
   * in-process backends do, so the browser is not a second recipe — only a second
   * runtime for the same `restorer.onnx`.
   * @returns {Float32Array}
   */
  denoiser_input() {
    const ret = wasm.intake_denoiser_input(this.__wbg_ptr);
    var v1 = getArrayF32FromWasm0(ret[0], ret[1]).slice();
    wasm.__wbindgen_free(ret[0], ret[1] * 4, 4);
    return v1;
  }
  /**
   * The size of the tensor [`Intake::denoiser_input`] returns, as `[width, height]`: the
   * raster's size rounded up to a multiple of 16, which is what the network's four 2x
   * downsamplings require. The tensor itself is `1 x 3 x height x width`, planar.
   * @returns {Uint32Array}
   */
  get denoiser_input_size() {
    const ret = wasm.intake_denoiser_input_size(this.__wbg_ptr);
    var v1 = getArrayU32FromWasm0(ret[0], ret[1]).slice();
    wasm.__wbindgen_free(ret[0], ret[1] * 4, 4);
    return v1;
  }
  /**
   * The height the tracer will see.
   * @returns {number}
   */
  get height() {
    const ret = wasm.intake_height(this.__wbg_ptr);
    return ret >>> 0;
  }
  /**
   * How far this raster disagrees with `svg` where the trace claims a flat interior —
   * `inkvec_restore::decide`'s signal, and the one `--restore auto` decides on. Above
   * [`denoiser_threshold`] the input is treated as damaged. `undefined` when the SVG
   * could not be rendered or has no flat interior to measure.
   * @param {string} svg
   * @returns {number | undefined}
   */
  residual(svg) {
    const ptr0 = passStringToWasm0(svg, wasm.__wbindgen_malloc, wasm.__wbindgen_realloc);
    const len0 = WASM_VECTOR_LEN;
    const ret = wasm.intake_residual(this.__wbg_ptr, ptr0, len0);
    return ret[0] === 0 ? undefined : ret[1];
  }
  /**
   * The raster as RGBA8, for showing the page what the denoiser did.
   * @returns {Uint8Array}
   */
  rgba8() {
    const ret = wasm.intake_rgba8(this.__wbg_ptr);
    var v1 = getArrayU8FromWasm0(ret[0], ret[1]).slice();
    wasm.__wbindgen_free(ret[0], ret[1] * 1, 1);
    return v1;
  }
  /**
   * Take the network's output — the same `1 x 3 x height x width` planar layout — as the
   * raster to trace: cropped back to size, quantised to 256 levels, extremes snapped,
   * alpha carried through, all of it `inkvec_restore::network_output`.
   *
   * The trace that follows is then forced onto soft intake, as `--restore` forces it: a
   * denoised raster can look clean enough that the edge-width and ringing detectors no
   * longer open soft intake by themselves, and the network was validated with it open.
   * @param {Float32Array} chw
   */
  take_denoiser_output(chw) {
    const ptr0 = passArrayF32ToWasm0(chw, wasm.__wbindgen_malloc);
    const len0 = WASM_VECTOR_LEN;
    const ret = wasm.intake_take_denoiser_output(this.__wbg_ptr, ptr0, len0);
    if (ret[1]) {
      throw takeFromExternrefTable0(ret[0]);
    }
  }
  /**
   * Trace it, consuming the intake. `trace` when the answer is only needed once.
   * @returns {string}
   */
  traceOnce() {
    let deferred2_0;
    let deferred2_1;
    try {
      const ptr = this.__destroy_into_raw();
      const ret = wasm.intake_traceOnce(ptr);
      var ptr1 = ret[0];
      var len1 = ret[1];
      if (ret[3]) {
        ptr1 = 0;
        len1 = 0;
        throw takeFromExternrefTable0(ret[2]);
      }
      deferred2_0 = ptr1;
      deferred2_1 = len1;
      return getStringFromWasm0(ptr1, len1);
    } finally {
      wasm.__wbindgen_free(deferred2_0, deferred2_1, 1);
    }
  }
  /**
   * Trace it, without consuming: `auto` needs one trace before it can decide whether to
   * denoise, and keeps that trace when the input turns out to be undamaged.
   *
   * The clone this takes is the raster only. It is the price of asking for the same trace
   * twice, and it is small next to the trace.
   * @returns {string}
   */
  trace() {
    let deferred2_0;
    let deferred2_1;
    try {
      const ret = wasm.intake_trace(this.__wbg_ptr);
      var ptr1 = ret[0];
      var len1 = ret[1];
      if (ret[3]) {
        ptr1 = 0;
        len1 = 0;
        throw takeFromExternrefTable0(ret[2]);
      }
      deferred2_0 = ptr1;
      deferred2_1 = len1;
      return getStringFromWasm0(ptr1, len1);
    } finally {
      wasm.__wbindgen_free(deferred2_0, deferred2_1, 1);
    }
  }
  /**
   * The width the tracer will see, after `max_dim` and any intake normalisation. This is
   * the size the denoiser runs at, which is the point of denoising here rather than
   * before the decode: the network must see the raster the tracer sees.
   * @returns {number}
   */
  get width() {
    const ret = wasm.intake_width(this.__wbg_ptr);
    return ret >>> 0;
  }
}
if (Symbol.dispose) Intake.prototype[Symbol.dispose] = Intake.prototype.free;

/**
 * The build target the contract fixtures key their SVG hashes by (`inkvec::build_target`):
 * `wasm32-unknown` for both builds.
 * @returns {string}
 */
export function build_target() {
  let deferred1_0;
  let deferred1_1;
  try {
    const ret = wasm.build_target();
    deferred1_0 = ret[0];
    deferred1_1 = ret[1];
    return getStringFromWasm0(ret[0], ret[1]);
  } finally {
    wasm.__wbindgen_free(deferred1_0, deferred1_1, 1);
  }
}

/**
 * Every option at its default, as a JSON object.
 * @returns {string}
 */
export function default_options_json() {
  let deferred1_0;
  let deferred1_1;
  try {
    const ret = wasm.default_options_json();
    deferred1_0 = ret[0];
    deferred1_1 = ret[1];
    return getStringFromWasm0(ret[0], ret[1]);
  } finally {
    wasm.__wbindgen_free(deferred1_0, deferred1_1, 1);
  }
}

/**
 * The SHA-256 the weights must hash to, so a page can refuse a truncated or tampered
 * download the way `inkvec_restore::pull_onnx_weights` refuses one.
 * @returns {string}
 */
export function denoiser_model_sha256() {
  let deferred1_0;
  let deferred1_1;
  try {
    const ret = wasm.denoiser_model_sha256();
    deferred1_0 = ret[0];
    deferred1_1 = ret[1];
    return getStringFromWasm0(ret[0], ret[1]);
  } finally {
    wasm.__wbindgen_free(deferred1_0, deferred1_1, 1);
  }
}

/**
 * Where the denoiser weights come from: the same `restorer.onnx` the command line pulls,
 * from the same Hugging Face repository.
 * @returns {string}
 */
export function denoiser_model_url() {
  let deferred1_0;
  let deferred1_1;
  try {
    const ret = wasm.denoiser_model_url();
    deferred1_0 = ret[0];
    deferred1_1 = ret[1];
    return getStringFromWasm0(ret[0], ret[1]);
  } finally {
    wasm.__wbindgen_free(deferred1_0, deferred1_1, 1);
  }
}

/**
 * The interior residual above which `auto` denoises, `inkvec_restore::Options`' default.
 * @returns {number}
 */
export function denoiser_threshold() {
  const ret = wasm.denoiser_threshold();
  return ret;
}

/**
 * The JSON Schema of the options: byte for byte `bindings/options.schema.json`.
 * @returns {string}
 */
export function options_schema_json() {
  let deferred1_0;
  let deferred1_1;
  try {
    const ret = wasm.options_schema_json();
    deferred1_0 = ret[0];
    deferred1_1 = ret[1];
    return getStringFromWasm0(ret[0], ret[1]);
  } finally {
    wasm.__wbindgen_free(deferred1_0, deferred1_1, 1);
  }
}

/**
 * Decode an image and run the pipeline up to the point the denoiser would see it, for a
 * caller that wants to denoise it there. The arguments are [`trace`]'s.
 *
 * `trace(bytes, options)` is `prepare(bytes, options).traceOnce()`; the page calls this one
 * instead when it has a denoiser to run in between.
 * @param {Uint8Array} bytes
 * @param {string} options
 * @returns {Intake}
 */
export function prepare(bytes, options) {
  const ptr0 = passArray8ToWasm0(bytes, wasm.__wbindgen_malloc);
  const len0 = WASM_VECTOR_LEN;
  const ptr1 = passStringToWasm0(options, wasm.__wbindgen_malloc, wasm.__wbindgen_realloc);
  const len1 = WASM_VECTOR_LEN;
  const ret = wasm.prepare(ptr0, len0, ptr1, len1);
  if (ret[2]) {
    throw takeFromExternrefTable0(ret[1]);
  }
  return Intake.__wrap(ret[0]);
}

/**
 * How editable an SVG is, as a JSON object of counts: `nodes`, `cubics`, `handles`,
 * `axisHandles`, `joins`, `smoothJoins`, `alignedNodes`. `inkvec_svgmin::structure`, the
 * same measurement the desktop app's editability card reports.
 * @param {string} svg
 * @returns {string}
 */
export function structure_json(svg) {
  let deferred2_0;
  let deferred2_1;
  try {
    const ptr0 = passStringToWasm0(svg, wasm.__wbindgen_malloc, wasm.__wbindgen_realloc);
    const len0 = WASM_VECTOR_LEN;
    const ret = wasm.structure_json(ptr0, len0);
    deferred2_0 = ret[0];
    deferred2_1 = ret[1];
    return getStringFromWasm0(ret[0], ret[1]);
  } finally {
    wasm.__wbindgen_free(deferred2_0, deferred2_1, 1);
  }
}

/**
 * Whether this is the threaded build, whose pool `initThreadPool` starts.
 *
 * How many workers to start is left to JavaScript: only the page knows whether it is
 * allowed to (`crossOriginIsolated`) and how many cores the visitor has agreed to give it.
 * @returns {boolean}
 */
export function threads_available() {
  const ret = wasm.threads_available();
  return ret !== 0;
}

/**
 * Trace image bytes to an SVG string, with the options as a JSON object --
 * [`trace_json`]'s options, and the same defaults for whatever is missing. The
 * difference is the route: this is `prepare(bytes, options).traceOnce()`, the pair the
 * page uses when it has a denoiser to run in between, so a page that never denoises and a
 * page that does trace the same way.
 * @param {Uint8Array} bytes
 * @param {string} options
 * @returns {string}
 */
export function trace(bytes, options) {
  let deferred4_0;
  let deferred4_1;
  try {
    const ptr0 = passArray8ToWasm0(bytes, wasm.__wbindgen_malloc);
    const len0 = WASM_VECTOR_LEN;
    const ptr1 = passStringToWasm0(options, wasm.__wbindgen_malloc, wasm.__wbindgen_realloc);
    const len1 = WASM_VECTOR_LEN;
    const ret = wasm.trace(ptr0, len0, ptr1, len1);
    var ptr3 = ret[0];
    var len3 = ret[1];
    if (ret[3]) {
      ptr3 = 0;
      len3 = 0;
      throw takeFromExternrefTable0(ret[2]);
    }
    deferred4_0 = ptr3;
    deferred4_1 = len3;
    return getStringFromWasm0(ptr3, len3);
  } finally {
    wasm.__wbindgen_free(deferred4_0, deferred4_1, 1);
  }
}

/**
 * Trace an encoded image (PNG, JPEG, WebP, GIF, BMP or TIFF) to an SVG string, with the
 * options as a JSON object -- `inkvec::trace` with `inkvec::Options::from_json(options)`.
 * Missing keys take their defaults; `""` and `"{}"` mean all defaults.
 * @param {Uint8Array} bytes
 * @param {string} options
 * @returns {string}
 */
export function trace_json(bytes, options) {
  let deferred4_0;
  let deferred4_1;
  try {
    const ptr0 = passArray8ToWasm0(bytes, wasm.__wbindgen_malloc);
    const len0 = WASM_VECTOR_LEN;
    const ptr1 = passStringToWasm0(options, wasm.__wbindgen_malloc, wasm.__wbindgen_realloc);
    const len1 = WASM_VECTOR_LEN;
    const ret = wasm.trace_json(ptr0, len0, ptr1, len1);
    var ptr3 = ret[0];
    var len3 = ret[1];
    if (ret[3]) {
      ptr3 = 0;
      len3 = 0;
      throw takeFromExternrefTable0(ret[2]);
    }
    deferred4_0 = ptr3;
    deferred4_1 = len3;
    return getStringFromWasm0(ptr3, len3);
  } finally {
    wasm.__wbindgen_free(deferred4_0, deferred4_1, 1);
  }
}

/**
 * Trace raw pixels -- straight RGBA8, row-major, exactly `width * height * 4` bytes, as in
 * `ImageData.data` -- to an SVG string. `inkvec::trace_rgba`; the options as for
 * [`trace_json`]. Byte-identical to [`trace_json`] on a PNG of the same pixels.
 * @param {Uint8Array} pixels
 * @param {number} width
 * @param {number} height
 * @param {string} options
 * @returns {string}
 */
export function trace_rgba_json(pixels, width, height, options) {
  let deferred4_0;
  let deferred4_1;
  try {
    const ptr0 = passArray8ToWasm0(pixels, wasm.__wbindgen_malloc);
    const len0 = WASM_VECTOR_LEN;
    const ptr1 = passStringToWasm0(options, wasm.__wbindgen_malloc, wasm.__wbindgen_realloc);
    const len1 = WASM_VECTOR_LEN;
    const ret = wasm.trace_rgba_json(ptr0, len0, width, height, ptr1, len1);
    var ptr3 = ret[0];
    var len3 = ret[1];
    if (ret[3]) {
      ptr3 = 0;
      len3 = 0;
      throw takeFromExternrefTable0(ret[2]);
    }
    deferred4_0 = ptr3;
    deferred4_1 = len3;
    return getStringFromWasm0(ptr3, len3);
  } finally {
    wasm.__wbindgen_free(deferred4_0, deferred4_1, 1);
  }
}

/**
 * The tracer's version, for the page footer.
 * @returns {string}
 */
export function version() {
  let deferred1_0;
  let deferred1_1;
  try {
    const ret = wasm.version();
    deferred1_0 = ret[0];
    deferred1_1 = ret[1];
    return getStringFromWasm0(ret[0], ret[1]);
  } finally {
    wasm.__wbindgen_free(deferred1_0, deferred1_1, 1);
  }
}
