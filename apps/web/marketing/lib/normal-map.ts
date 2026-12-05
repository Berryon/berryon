export type NormalMapOptions = {
  strength: number;
  blur: number;
  invertX: boolean;
  invertY: boolean;
};

function sample(luminance: Float32Array, width: number, height: number, x: number, y: number) {
  const clampedX = Math.max(0, Math.min(width - 1, x));
  const clampedY = Math.max(0, Math.min(height - 1, y));
  return luminance[clampedY * width + clampedX] ?? 0;
}

function blurLuminance(source: Float32Array, width: number, height: number, radius: number) {
  if (!radius) return source;
  const horizontal = new Float32Array(source.length);
  const result = new Float32Array(source.length);
  const diameter = radius * 2 + 1;
  for (let y = 0; y < height; y += 1) {
    let total = 0;
    for (let offset = -radius; offset <= radius; offset += 1) {
      total += sample(source, width, height, offset, y);
    }
    for (let x = 0; x < width; x += 1) {
      horizontal[y * width + x] = total / diameter;
      total += sample(source, width, height, x + radius + 1, y);
      total -= sample(source, width, height, x - radius, y);
    }
  }
  for (let x = 0; x < width; x += 1) {
    let total = 0;
    for (let offset = -radius; offset <= radius; offset += 1) {
      total += sample(horizontal, width, height, x, offset);
    }
    for (let y = 0; y < height; y += 1) {
      result[y * width + x] = total / diameter;
      total += sample(horizontal, width, height, x, y + radius + 1);
      total -= sample(horizontal, width, height, x, y - radius);
    }
  }
  return result;
}

/** Converts image luminance to tangent-space normals: default -Y; invert Y for OpenGL/Blender. */
export function createNormalMap(
  pixels: Uint8ClampedArray,
  width: number,
  height: number,
  options: NormalMapOptions,
): Uint8ClampedArray {
  const luminance = new Float32Array(width * height);
  for (let index = 0; index < luminance.length; index += 1) {
    const pixel = index * 4;
    luminance[index] =
      (pixels[pixel] ?? 0) * 0.2126 +
      (pixels[pixel + 1] ?? 0) * 0.7152 +
      (pixels[pixel + 2] ?? 0) * 0.0722;
  }
  const source = blurLuminance(luminance, width, height, Math.max(0, Math.round(options.blur)));
  const output = new Uint8ClampedArray(pixels.length);
  const directionX = options.invertX ? 1 : -1;
  const directionY = options.invertY ? 1 : -1;

  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      const left = sample(source, width, height, x - 1, y);
      const right = sample(source, width, height, x + 1, y);
      const up = sample(source, width, height, x, y - 1);
      const down = sample(source, width, height, x, y + 1);
      const normalX = (right - left) * options.strength * directionX;
      const normalY = (down - up) * options.strength * directionY;
      const length = Math.hypot(normalX, normalY, 1);
      const pixel = (y * width + x) * 4;
      output[pixel] = Math.round(((normalX / length) * 0.5 + 0.5) * 255);
      output[pixel + 1] = Math.round(((normalY / length) * 0.5 + 0.5) * 255);
      output[pixel + 2] = Math.round(((1 / length) * 0.5 + 0.5) * 255);
      output[pixel + 3] = 255;
    }
  }
  return output;
}

export function drawNormalMap(
  canvas: HTMLCanvasElement,
  image: CanvasImageSource,
  width: number,
  height: number,
  options: NormalMapOptions,
) {
  canvas.width = width;
  canvas.height = height;
  const context = canvas.getContext("2d", { willReadFrequently: true });
  if (!context) throw new Error("CANVAS_CONTEXT_UNAVAILABLE");
  context.drawImage(image, 0, 0, width, height);
  const frame = context.getImageData(0, 0, width, height);
  frame.data.set(createNormalMap(frame.data, width, height, options));
  context.putImageData(frame, 0, 0);
}
