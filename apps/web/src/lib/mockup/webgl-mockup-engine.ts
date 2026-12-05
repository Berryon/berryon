import type { MockupBlendMode, MockupDecalLayer } from "@repo/shared";
import { loadCdnImage } from "@/lib/cdn-image";
import type { PreparedMockupSurface } from "./mockup-surface-maps";

const VERTEX_SHADER_SOURCE = `
attribute vec2 a_position;
varying vec2 v_uv;
void main() {
  v_uv = a_position * 0.5 + 0.5;
  v_uv.y = 1.0 - v_uv.y;
  gl_Position = vec4(a_position, 0.0, 1.0);
}
`;

const BASE_FRAGMENT_SOURCE = `
precision mediump float;
varying vec2 v_uv;
uniform sampler2D u_baseImage;
void main() {
  gl_FragColor = texture2D(u_baseImage, v_uv);
}
`;

/**
 * Physically-grounded 3D surface decal projection shader:
 * - Warps decal UV along the surface depth gradient (dDepth/dx, dDepth/dy) + local depth curvature
 * - Blends decal in linear RGB space with the surface's real folds/shadows (shadeMap.r)
 *   and restores bright specular glints (shadeMap.g) on top of the printed graphic
 * - Respects foreground subject alpha mask (foregroundMap.r) when clipToSubject is active
 */
const DECAL_FRAGMENT_SOURCE = `
precision mediump float;
varying vec2 v_uv;

uniform sampler2D u_baseImage;
uniform sampler2D u_decalImage;
uniform sampler2D u_depthMap;
uniform sampler2D u_shadeMap;
uniform sampler2D u_foregroundMap;

uniform vec2 u_surfaceSize;
uniform vec2 u_decalCenter;
uniform vec2 u_decalHalfSize;
uniform float u_decalSin;
uniform float u_decalCos;
uniform float u_opacity;
uniform float u_warpStrength;
uniform float u_lightingStrength;
uniform float u_clipToSubject;
uniform int u_blendMode;

vec3 toLinear(vec3 c) {
  return pow(max(c, vec3(0.0)), vec3(2.2));
}

vec3 toSrgb(vec3 c) {
  return pow(clamp(c, 0.0, 1.0), vec3(1.0 / 2.2));
}

float sampleDepth(vec2 uv) {
  return texture2D(u_depthMap, clamp(uv, vec2(0.002), vec2(0.998))).r;
}

void main() {
  vec2 aspect = vec2(u_surfaceSize.x / max(u_surfaceSize.y, 1.0), 1.0);
  vec2 delta = (v_uv - u_decalCenter) * aspect;

  // Rotate into decal-aligned coordinates
  vec2 rot = vec2(
    delta.x * u_decalCos + delta.y * u_decalSin,
    -delta.x * u_decalSin + delta.y * u_decalCos
  );
  vec2 halfScaled = u_decalHalfSize * aspect;
  vec2 localUv = rot / max(halfScaled * 2.0, vec2(0.0001)) + 0.5;

  // Early reject pixels well outside the decal bounds (leaving margin for warp)
  if (localUv.x < -0.25 || localUv.x > 1.25 || localUv.y < -0.25 || localUv.y > 1.25) {
    discard;
  }

  // Compute local surface slope (Sobel gradient of depth) & relative elevation
  vec2 texel = vec2(1.0 / 256.0);
  float dL = sampleDepth(v_uv - vec2(texel.x, 0.0));
  float dR = sampleDepth(v_uv + vec2(texel.x, 0.0));
  float dT = sampleDepth(v_uv - vec2(0.0, texel.y));
  float dB = sampleDepth(v_uv + vec2(0.0, texel.y));
  float dHere = sampleDepth(v_uv);
  float dCenter = sampleDepth(u_decalCenter);

  // Depth gradient rotated into decal local frame
  vec2 grad = vec2(dR - dL, dB - dT);
  vec2 gradLocal = vec2(
    grad.x * u_decalCos + grad.y * u_decalSin,
    -grad.x * u_decalSin + grad.y * u_decalCos
  );

  // Tangential fold displacement + mild depth foreshortening around curves
  float depthDelta = dHere - dCenter;
  vec2 radialOffset = (localUv - 0.5) * (-depthDelta * 0.48 * u_warpStrength);
  vec2 foldOffset = gradLocal * (0.42 * u_warpStrength);
  vec2 warpedUv = localUv + foldOffset + radialOffset;

  if (warpedUv.x < 0.0 || warpedUv.x > 1.0 || warpedUv.y < 0.0 || warpedUv.y > 1.0) {
    discard;
  }

  // Smooth anti-aliased border at decal edges
  float edge = min(
    min(smoothstep(0.0, 0.008, warpedUv.x), smoothstep(0.0, 0.008, 1.0 - warpedUv.x)),
    min(smoothstep(0.0, 0.008, warpedUv.y), smoothstep(0.0, 0.008, 1.0 - warpedUv.y))
  );

  vec4 decalTex = texture2D(u_decalImage, warpedUv);
  float fgMask = mix(1.0, texture2D(u_foregroundMap, v_uv).r, u_clipToSubject);
  float finalAlpha = decalTex.a * u_opacity * edge * fgMask;
  if (finalAlpha <= 0.003) {
    discard;
  }

  vec3 baseSrgb = texture2D(u_baseImage, v_uv).rgb;
  vec3 baseLin = toLinear(baseSrgb);
  vec3 decalLin = toLinear(decalTex.rgb);

  vec3 shadeSample = texture2D(u_shadeMap, v_uv).rgb;
  // shadeSample.r encodes relative local lighting (0.5 = neutral 1.0x)
  float shadeFactor = mix(1.0, clamp(shadeSample.r * 2.0, 0.25, 1.65), u_lightingStrength);
  float specular = shadeSample.g * u_lightingStrength;

  // Normal-based micro-shading boost from depth creases
  float slopeShade = clamp(1.0 - dot(grad, vec2(0.55, 0.85)) * 1.4 * u_lightingStrength, 0.72, 1.18);

  vec3 shadedLin;
  if (u_blendMode == 1) {
    // Multiply
    shadedLin = decalLin * baseLin * 1.35;
  } else if (u_blendMode == 2) {
    // Screen
    shadedLin = 1.0 - (1.0 - decalLin) * (1.0 - baseLin * 0.45);
  } else if (u_blendMode == 3) {
    // Normal (flat graphic)
    shadedLin = decalLin;
  } else {
    // Realistic (Lovart-style linear shading + surface texture + specular highlight recovery)
    shadedLin = decalLin * shadeFactor * slopeShade;
    // Slight ambient base tint so dark fabrics absorb ink naturally
    float baseLum = dot(baseLin, vec3(0.2126, 0.7152, 0.0722));
    shadedLin = mix(shadedLin, shadedLin * (0.72 + 0.55 * baseLum), 0.28 * u_lightingStrength);
    // Specular glints shine over the printed surface
    shadedLin += vec3(specular * 0.22);
  }

  gl_FragColor = vec4(toSrgb(shadedLin), finalAlpha);
}
`;

const BLEND_MODE_INDEX: Record<MockupBlendMode, number> = {
  realistic: 0,
  multiply: 1,
  screen: 2,
  normal: 3,
};

const decalImageCache = new Map<string, Promise<HTMLImageElement>>();

export function loadDecalImage(src: string): Promise<HTMLImageElement> {
  const existing = decalImageCache.get(src);
  if (existing) return existing;
  const promise = new Promise<HTMLImageElement>((resolve, reject) => {
    const img = loadCdnImage(src);
    if (img.complete && img.naturalWidth > 0) {
      resolve(img);
      return;
    }
    img.onload = () => resolve(img);
    img.onerror = () => {
      decalImageCache.delete(src);
      reject(new Error(`Failed to load decal image: ${src}`));
    };
  });
  decalImageCache.set(src, promise);
  return promise;
}

function compileShader(
  gl: WebGLRenderingContext,
  type: number,
  source: string,
): WebGLShader | null {
  const shader = gl.createShader(type);
  if (!shader) return null;
  gl.shaderSource(shader, source);
  gl.compileShader(shader);
  if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
    console.error("[WebGLMockupRenderer] Shader compile failed:", gl.getShaderInfoLog(shader));
    gl.deleteShader(shader);
    return null;
  }
  return shader;
}

function createProgram(
  gl: WebGLRenderingContext,
  vertSrc: string,
  fragSrc: string,
): WebGLProgram | null {
  const vert = compileShader(gl, gl.VERTEX_SHADER, vertSrc);
  const frag = compileShader(gl, gl.FRAGMENT_SHADER, fragSrc);
  if (!vert || !frag) return null;
  const program = gl.createProgram();
  if (!program) return null;
  gl.attachShader(program, vert);
  gl.attachShader(program, frag);
  gl.linkProgram(program);
  gl.deleteShader(vert);
  gl.deleteShader(frag);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
    console.error("[WebGLMockupRenderer] Program link failed:", gl.getProgramInfoLog(program));
    gl.deleteProgram(program);
    return null;
  }
  return program;
}

function createTexture(gl: WebGLRenderingContext, source: TexImageSource): WebGLTexture | null {
  const tex = gl.createTexture();
  if (!tex) return null;
  gl.bindTexture(gl.TEXTURE_2D, tex);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, source);
  return tex;
}

function bindShaderProgram(gl: WebGLRenderingContext, program: WebGLProgram) {
  // biome-ignore lint/correctness/useHookAtTopLevel: WebGLRenderingContext.useProgram is a WebGL API, not a React hook.
  gl.useProgram(program);
}

export class WebGLMockupRenderer {
  private gl: WebGLRenderingContext | null = null;
  private baseProgram: WebGLProgram | null = null;
  private decalProgram: WebGLProgram | null = null;
  private quadBuffer: WebGLBuffer | null = null;
  private surfaceKey = "";
  private baseTex: WebGLTexture | null = null;
  private depthTex: WebGLTexture | null = null;
  private shadeTex: WebGLTexture | null = null;
  private foregroundTex: WebGLTexture | null = null;
  private decalTextures = new Map<string, WebGLTexture>();

  constructor(private readonly canvas: HTMLCanvasElement) {
    const gl = canvas.getContext("webgl", {
      alpha: true,
      antialias: true,
      premultipliedAlpha: false,
      preserveDrawingBuffer: true,
    });
    if (!gl) return;
    const baseProgram = createProgram(gl, VERTEX_SHADER_SOURCE, BASE_FRAGMENT_SOURCE);
    const decalProgram = createProgram(gl, VERTEX_SHADER_SOURCE, DECAL_FRAGMENT_SOURCE);
    if (!baseProgram || !decalProgram) return;

    const quadBuffer = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, quadBuffer);
    gl.bufferData(
      gl.ARRAY_BUFFER,
      new Float32Array([-1, -1, 1, -1, -1, 1, -1, 1, 1, -1, 1, 1]),
      gl.STATIC_DRAW,
    );

    this.gl = gl;
    this.baseProgram = baseProgram;
    this.decalProgram = decalProgram;
    this.quadBuffer = quadBuffer;
  }

  get isWebGLAvailable(): boolean {
    return Boolean(this.gl && this.baseProgram && this.decalProgram);
  }

  private bindSurface(surface: PreparedMockupSurface) {
    const gl = this.gl;
    if (!gl) return;
    const key = `${surface.baseImage.src}|${surface.mode}`;
    if (this.surfaceKey === key && this.baseTex) return;

    if (this.baseTex) gl.deleteTexture(this.baseTex);
    if (this.depthTex) gl.deleteTexture(this.depthTex);
    if (this.shadeTex) gl.deleteTexture(this.shadeTex);
    if (this.foregroundTex) gl.deleteTexture(this.foregroundTex);

    this.baseTex = createTexture(gl, surface.baseImage);
    this.depthTex = createTexture(gl, surface.depthCanvas);
    this.shadeTex = createTexture(gl, surface.shadeCanvas);
    this.foregroundTex = createTexture(gl, surface.foregroundCanvas);
    this.surfaceKey = key;
  }

  private getOrUploadDecalTexture(src: string, image: HTMLImageElement): WebGLTexture | null {
    const gl = this.gl;
    if (!gl) return null;
    const existing = this.decalTextures.get(src);
    if (existing) return existing;
    const tex = createTexture(gl, image);
    if (tex) this.decalTextures.set(src, tex);
    return tex;
  }

  async render(
    surface: PreparedMockupSurface,
    decals: readonly MockupDecalLayer[],
    outputWidth: number,
    outputHeight: number,
  ): Promise<void> {
    const w = Math.max(1, Math.round(outputWidth));
    const h = Math.max(1, Math.round(outputHeight));
    if (this.canvas.width !== w || this.canvas.height !== h) {
      this.canvas.width = w;
      this.canvas.height = h;
    }

    const loadedDecals = await Promise.all(
      decals.map(async (decal) => {
        try {
          const image = await loadDecalImage(decal.src);
          return { decal, image };
        } catch {
          return null;
        }
      }),
    );
    const readyDecals = loadedDecals.filter(
      (entry): entry is { decal: MockupDecalLayer; image: HTMLImageElement } => entry !== null,
    );

    if (!this.isWebGLAvailable || !this.gl || !this.baseProgram || !this.decalProgram) {
      this.renderCanvas2DFallback(surface, readyDecals, w, h);
      return;
    }

    const gl = this.gl;
    this.bindSurface(surface);
    gl.viewport(0, 0, w, h);
    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT);

    // 1. Draw base mockup photo
    gl.disable(gl.BLEND);
    bindShaderProgram(gl, this.baseProgram);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.quadBuffer);
    const basePosLoc = gl.getAttribLocation(this.baseProgram, "a_position");
    gl.enableVertexAttribArray(basePosLoc);
    gl.vertexAttribPointer(basePosLoc, 2, gl.FLOAT, false, 0, 0);

    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, this.baseTex);
    gl.uniform1i(gl.getUniformLocation(this.baseProgram, "u_baseImage"), 0);
    gl.drawArrays(gl.TRIANGLES, 0, 6);

    if (readyDecals.length === 0) return;

    // 2. Draw each decal projected onto the 3D surface
    gl.enable(gl.BLEND);
    gl.blendFuncSeparate(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA, gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    bindShaderProgram(gl, this.decalProgram);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.quadBuffer);
    const posLoc = gl.getAttribLocation(this.decalProgram, "a_position");
    gl.enableVertexAttribArray(posLoc);
    gl.vertexAttribPointer(posLoc, 2, gl.FLOAT, false, 0, 0);

    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, this.baseTex);
    gl.uniform1i(gl.getUniformLocation(this.decalProgram, "u_baseImage"), 0);

    gl.activeTexture(gl.TEXTURE2);
    gl.bindTexture(gl.TEXTURE_2D, this.depthTex);
    gl.uniform1i(gl.getUniformLocation(this.decalProgram, "u_depthMap"), 2);

    gl.activeTexture(gl.TEXTURE3);
    gl.bindTexture(gl.TEXTURE_2D, this.shadeTex);
    gl.uniform1i(gl.getUniformLocation(this.decalProgram, "u_shadeMap"), 3);

    gl.activeTexture(gl.TEXTURE4);
    gl.bindTexture(gl.TEXTURE_2D, this.foregroundTex);
    gl.uniform1i(gl.getUniformLocation(this.decalProgram, "u_foregroundMap"), 4);

    gl.uniform2f(gl.getUniformLocation(this.decalProgram, "u_surfaceSize"), w, h);

    for (const { decal, image } of readyDecals) {
      const decalTex = this.getOrUploadDecalTexture(decal.src, image);
      if (!decalTex) continue;

      gl.activeTexture(gl.TEXTURE1);
      gl.bindTexture(gl.TEXTURE_2D, decalTex);
      gl.uniform1i(gl.getUniformLocation(this.decalProgram, "u_decalImage"), 1);

      gl.uniform2f(gl.getUniformLocation(this.decalProgram, "u_decalCenter"), decal.x, decal.y);
      gl.uniform2f(
        gl.getUniformLocation(this.decalProgram, "u_decalHalfSize"),
        decal.w / 2,
        decal.h / 2,
      );
      gl.uniform1f(
        gl.getUniformLocation(this.decalProgram, "u_decalSin"),
        Math.sin(decal.rotation),
      );
      gl.uniform1f(
        gl.getUniformLocation(this.decalProgram, "u_decalCos"),
        Math.cos(decal.rotation),
      );
      gl.uniform1f(gl.getUniformLocation(this.decalProgram, "u_opacity"), decal.opacity);
      gl.uniform1f(gl.getUniformLocation(this.decalProgram, "u_warpStrength"), decal.warpStrength);
      gl.uniform1f(
        gl.getUniformLocation(this.decalProgram, "u_lightingStrength"),
        decal.lightingStrength,
      );
      gl.uniform1f(
        gl.getUniformLocation(this.decalProgram, "u_clipToSubject"),
        decal.clipToSubject ? 1 : 0,
      );
      gl.uniform1i(
        gl.getUniformLocation(this.decalProgram, "u_blendMode"),
        BLEND_MODE_INDEX[decal.blendMode],
      );

      gl.drawArrays(gl.TRIANGLES, 0, 6);
    }
  }

  private renderCanvas2DFallback(
    surface: PreparedMockupSurface,
    decals: Array<{ decal: MockupDecalLayer; image: HTMLImageElement }>,
    w: number,
    h: number,
  ) {
    const ctx = this.canvas.getContext("2d");
    if (!ctx) return;
    ctx.clearRect(0, 0, w, h);
    ctx.drawImage(surface.baseImage, 0, 0, w, h);
    for (const { decal, image } of decals) {
      ctx.save();
      ctx.globalAlpha = decal.opacity;
      if (decal.blendMode === "multiply") ctx.globalCompositeOperation = "multiply";
      else if (decal.blendMode === "screen") ctx.globalCompositeOperation = "screen";
      ctx.translate(decal.x * w, decal.y * h);
      ctx.rotate(decal.rotation);
      ctx.drawImage(image, (-decal.w * w) / 2, (-decal.h * h) / 2, decal.w * w, decal.h * h);
      ctx.restore();
    }
  }

  dispose() {
    const gl = this.gl;
    if (!gl) return;
    if (this.baseTex) gl.deleteTexture(this.baseTex);
    if (this.depthTex) gl.deleteTexture(this.depthTex);
    if (this.shadeTex) gl.deleteTexture(this.shadeTex);
    if (this.foregroundTex) gl.deleteTexture(this.foregroundTex);
    for (const tex of this.decalTextures.values()) gl.deleteTexture(tex);
    this.decalTextures.clear();
    if (this.quadBuffer) gl.deleteBuffer(this.quadBuffer);
    if (this.baseProgram) gl.deleteProgram(this.baseProgram);
    if (this.decalProgram) gl.deleteProgram(this.decalProgram);
    this.gl = null;
  }
}

/**
 * Renders a crisp full-resolution PNG File of the current Mockup composite
 * for instant 0-credit Rasterize or AI Polish submission.
 */
export async function renderMockupCompositeFile(input: {
  surface: PreparedMockupSurface;
  decals: readonly MockupDecalLayer[];
  maxEdge?: number;
  fileName?: string;
}): Promise<{ file: File; width: number; height: number }> {
  const maxEdge = input.maxEdge ?? 2048;
  const scale = Math.min(
    1,
    maxEdge / Math.max(input.surface.naturalWidth, input.surface.naturalHeight),
  );
  const width = Math.max(1, Math.round(input.surface.naturalWidth * scale));
  const height = Math.max(1, Math.round(input.surface.naturalHeight * scale));

  const canvas = document.createElement("canvas");
  const renderer = new WebGLMockupRenderer(canvas);
  try {
    await renderer.render(input.surface, input.decals, width, height);
    const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/png"));
    if (!blob) throw new Error("Unable to encode mockup image");
    return {
      file: new File([blob], input.fileName ?? "mockup-rasterized.png", { type: "image/png" }),
      width,
      height,
    };
  } finally {
    renderer.dispose();
  }
}
