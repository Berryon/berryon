import type { RecognizePointCandidate } from "@repo/shared";

function clamp01(value: number): number {
  return Math.min(1, Math.max(0, value));
}

export function normalizeRecognizeToolInput(raw: unknown): {
  objectLabel: string | null;
  candidates: RecognizePointCandidate[];
} {
  if (!raw || typeof raw !== "object") return { objectLabel: null, candidates: [] };
  const record = raw as Record<string, unknown>;
  const rawCandidates = Array.isArray(record.candidates) ? record.candidates : [];
  const seen = new Set<string>();
  const candidates: RecognizePointCandidate[] = [];

  for (const item of rawCandidates) {
    if (!item || typeof item !== "object") continue;
    const entry = item as Record<string, unknown>;
    const label = typeof entry.label === "string" ? entry.label.trim().slice(0, 80) : "";
    if (!label) continue;
    const key = label.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);

    let bbox: RecognizePointCandidate["bbox"];
    if (entry.bbox && typeof entry.bbox === "object") {
      const box = entry.bbox as Record<string, unknown>;
      const x = typeof box.x === "number" && Number.isFinite(box.x) ? clamp01(box.x) : null;
      const y = typeof box.y === "number" && Number.isFinite(box.y) ? clamp01(box.y) : null;
      const width =
        typeof box.width === "number" && Number.isFinite(box.width) ? clamp01(box.width) : null;
      const height =
        typeof box.height === "number" && Number.isFinite(box.height) ? clamp01(box.height) : null;
      if (
        x !== null &&
        y !== null &&
        width !== null &&
        height !== null &&
        width >= 0.01 &&
        height >= 0.01
      ) {
        bbox = {
          x,
          y,
          width: Math.min(width, 1 - x),
          height: Math.min(height, 1 - y),
        };
      }
    }

    candidates.push(bbox ? { label, bbox } : { label });
    if (candidates.length >= 4) break;
  }

  const primary =
    typeof record.primaryLabel === "string" && record.primaryLabel.trim()
      ? record.primaryLabel.trim().slice(0, 80)
      : (candidates[0]?.label ?? null);

  if (primary && !candidates.some((c) => c.label.toLowerCase() === primary.toLowerCase())) {
    candidates.unshift({ label: primary });
  }

  return {
    objectLabel: primary,
    candidates: candidates.slice(0, 4),
  };
}
