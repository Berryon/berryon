/**
 * D06 audio-node pure helpers: waveform preview bars, subtitle payload and duration copy.
 *
 * Audio is a first-class canvas node (generated TTS/music/SFX or uploaded audio). The UI decodes
 * the clip locally and needs a small, deterministic waveform preview, an optional auto-connected
 * subtitle payload and compact duration labels. Everything here is pure (no DOM, no Web Audio, no
 * network) so the audio-node UI slice can be unit-tested without media.
 */

/** Default number of waveform bars rendered by the audio node. */
export const NODE_FLOW_AUDIO_WAVEFORM_BARS = 48;

/** Subtitle text length cap shared by the audio node and its text node. */
export const AUDIO_SUBTITLE_MAX_LENGTH = 500;

const SUBTITLE_TITLE_MAX_LENGTH = 32;
const SUBTITLE_FALLBACK_TITLE = "音频字幕";

function finiteSample(value: unknown): number {
  return typeof value === "number" && Number.isFinite(value) ? value : 0;
}

/**
 * Reduce audio samples to a normalized bar waveform.
 *
 * Samples are split into `bars` contiguous buckets; each bucket contributes its RMS amplitude,
 * divided by the loudest bucket so the preview always fills 0..1 (all-silent input → all zeros).
 * Non-finite samples count as silence, undersampled inputs repeat the nearest sample, and invalid
 * input (empty samples, `bars <= 0`, non-finite bars) returns `[]`.
 */
export function computeNodeFlowAudioWaveform(
  samples: Float32Array | readonly number[],
  bars = NODE_FLOW_AUDIO_WAVEFORM_BARS,
): number[] {
  if (!samples || typeof samples.length !== "number") return [];
  if (!Number.isFinite(bars) || bars <= 0) return [];
  const barCount = Math.floor(bars);
  if (barCount <= 0) return [];
  const sampleCount = samples.length;
  if (sampleCount <= 0) return [];

  const amplitudes: number[] = [];
  for (let bar = 0; bar < barCount; bar += 1) {
    const start = Math.floor((bar * sampleCount) / barCount);
    const end = Math.max(start + 1, Math.floor(((bar + 1) * sampleCount) / barCount));
    const from = Math.min(start, sampleCount - 1);
    const to = Math.min(end, sampleCount);
    let sumSquares = 0;
    let count = 0;
    for (let index = from; index < to; index += 1) {
      const sample = finiteSample(samples[index]);
      sumSquares += sample * sample;
      count += 1;
    }
    amplitudes.push(count > 0 ? Math.sqrt(sumSquares / count) : 0);
  }

  const loudest = amplitudes.reduce((max, value) => Math.max(max, value), 0);
  if (!(loudest > 0)) return amplitudes.map(() => 0);
  return amplitudes.map((value) => Math.min(1, Math.max(0, value / loudest)));
}

/** Trim a subtitle string and cap it at {@link AUDIO_SUBTITLE_MAX_LENGTH}; non-strings → "". */
export function normalizeNodeFlowAudioSubtitle(text: string | null | undefined): string {
  if (typeof text !== "string") return "";
  return text.trim().slice(0, AUDIO_SUBTITLE_MAX_LENGTH);
}

/** Whether the audio node should auto-create (and connect) a subtitle text node. */
export function shouldCreateNodeFlowAudioSubtitle(
  withSubtitles: boolean,
  text: string | null | undefined,
): boolean {
  return Boolean(withSubtitles) && normalizeNodeFlowAudioSubtitle(text).length > 0;
}

/**
 * Payload for inserting the audio node's subtitle as an auto-connected text node, or null when the
 * text is empty after normalization. The title is the first 32 characters of the subtitle.
 */
export function buildNodeFlowAudioSubtitlePayload(
  audioNodeId: string,
  text: string,
): { title: string; text: string; sourceNodeId: string } | null {
  const normalized = normalizeNodeFlowAudioSubtitle(text);
  if (normalized.length === 0) return null;
  return {
    title: normalized.slice(0, SUBTITLE_TITLE_MAX_LENGTH) || SUBTITLE_FALLBACK_TITLE,
    text: normalized,
    sourceNodeId: audioNodeId,
  };
}

/**
 * Compact duration label: `m:ss` below one hour, `h:mm:ss` from one hour up. Seconds are rounded
 * to the nearest whole second; invalid or negative input renders `0:00`.
 */
export function formatNodeFlowAudioDuration(seconds: number | null | undefined): string {
  if (typeof seconds !== "number" || !Number.isFinite(seconds) || seconds < 0) return "0:00";
  const totalSeconds = Math.round(seconds);
  const hours = Math.floor(totalSeconds / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const remainder = totalSeconds % 60;
  const pad = (value: number) => String(value).padStart(2, "0");
  if (hours > 0) return `${hours}:${pad(minutes)}:${pad(remainder)}`;
  return `${minutes}:${pad(remainder)}`;
}

export type AudioNodeGenerationOutcome = "success" | "partial" | "failed";

/** Host-side outcome: the audio must persist; a requested subtitle that failed is a partial result. */
export function getAudioNodeGenerationOutcome(args: {
  audioPersisted: boolean;
  subtitleRequested: boolean;
  subtitlePersisted: boolean;
}): AudioNodeGenerationOutcome {
  if (!args.audioPersisted) return "failed";
  if (args.subtitleRequested && !args.subtitlePersisted) return "partial";
  return "success";
}
