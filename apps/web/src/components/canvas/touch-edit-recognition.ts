import type { RecognizePointBbox, RecognizePointCandidate, TouchEditArea } from "@repo/shared";
import { api } from "@/lib/api";
import { loadCdnImage } from "@/lib/cdn-image";
import { useComposerPins } from "@/stores/use-composer-pins";

const activeRequests = new Map<string, AbortController>();

export async function recognizePinObject(input: {
  pinId: string;
  imageUrl: string;
  x: number;
  y: number;
  area?: TouchEditArea;
  locale?: string;
}): Promise<void> {
  const prev = activeRequests.get(input.pinId);
  prev?.abort();
  const controller = new AbortController();
  activeRequests.set(input.pinId, controller);

  const store = useComposerPins.getState();
  store.setPinDetecting(input.pinId, true);

  try {
    const response = await api.api["ai-images"]["recognize-point"].$post(
      {
        json: {
          imageUrl: input.imageUrl,
          x: input.x,
          y: input.y,
          ...(input.area ? { area: input.area } : {}),
          ...(input.locale ? { locale: input.locale } : {}),
        },
      },
      { init: { signal: controller.signal } },
    );

    if (!response.ok || controller.signal.aborted) return;
    const payload = (await response.json()) as {
      success?: boolean;
      data?: {
        objectLabel: string | null;
        candidates: RecognizePointCandidate[];
      };
    };
    if (!payload.success || !payload.data || controller.signal.aborted) return;

    const latest = useComposerPins.getState();
    const stillExists = latest.pins.some((pin) => pin.pinId === input.pinId);
    if (!stillExists) return;

    latest.setPinCandidates(input.pinId, payload.data.candidates);
    const currentPin = latest.pins.find((pin) => pin.pinId === input.pinId);
    // Only fill objectLabel if the designer hasn't already typed a custom label.
    if (payload.data.objectLabel && !currentPin?.objectLabel?.trim()) {
      latest.commands?.update(input.pinId, { objectLabel: payload.data.objectLabel });
    }
  } catch {
    // Graceful silent fallback; the user can still enter a custom object label or instruction.
  } finally {
    if (activeRequests.get(input.pinId) === controller) {
      activeRequests.delete(input.pinId);
      useComposerPins.getState().setPinDetecting(input.pinId, false);
    }
  }
}

export function cancelPinRecognition(pinId: string) {
  activeRequests.get(pinId)?.abort();
  activeRequests.delete(pinId);
  useComposerPins.getState().setPinDetecting(pinId, false);
}

const cropCache = new Map<string, string>();

/** Renders a crisp 40x40 thumbnail of a detected candidate bbox for the Touch Edit dropdown. */
export async function renderCandidateThumb(
  imageUrl: string,
  bbox?: RecognizePointBbox,
): Promise<string | null> {
  if (!bbox) return null;
  const cacheKey = `${imageUrl}|${bbox.x.toFixed(3)},${bbox.y.toFixed(3)},${bbox.width.toFixed(3)},${bbox.height.toFixed(3)}`;
  const cached = cropCache.get(cacheKey);
  if (cached) return cached;

  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = loadCdnImage(imageUrl);
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error("Failed to load image for thumbnail"));
    });
    const sx = Math.max(0, Math.round(bbox.x * img.naturalWidth));
    const sy = Math.max(0, Math.round(bbox.y * img.naturalHeight));
    const sw = Math.max(
      1,
      Math.min(img.naturalWidth - sx, Math.round(bbox.width * img.naturalWidth)),
    );
    const sh = Math.max(
      1,
      Math.min(img.naturalHeight - sy, Math.round(bbox.height * img.naturalHeight)),
    );
    const canvas = document.createElement("canvas");
    canvas.width = 40;
    canvas.height = 40;
    const ctx = canvas.getContext("2d");
    if (!ctx) return null;
    const scale = Math.max(40 / sw, 40 / sh);
    const dw = sw * scale;
    const dh = sh * scale;
    ctx.drawImage(img, sx, sy, sw, sh, (40 - dw) / 2, (40 - dh) / 2, dw, dh);
    const dataUrl = canvas.toDataURL("image/jpeg", 0.8);
    if (cropCache.size > 60) {
      const oldest = cropCache.keys().next().value;
      if (oldest) cropCache.delete(oldest);
    }
    cropCache.set(cacheKey, dataUrl);
    return dataUrl;
  } catch {
    return null;
  }
}
