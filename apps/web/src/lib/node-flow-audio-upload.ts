import {
  type ALLOWED_ASSET_MEDIA_TYPES,
  ALLOWED_AUDIO_TYPES,
  MAX_ASSET_AUDIO_SIZE,
} from "@repo/shared";
import { api } from "@/lib/api";

/**
 * Upload a music/voiceover file into the user's asset library (presign → PUT R2 → confirm) and
 * return the CDN URL + display name for the timeline audio fields. Audio assets have no width/height;
 * the API's confirm contract accepts them without dimensions.
 */
export interface NodeFlowAudioUploadResult {
  url: string;
  name: string;
  mimeType: string;
  durationSeconds: number | null;
}

const AUDIO_TYPES: ReadonlySet<string> = new Set(ALLOWED_AUDIO_TYPES);

export function validateNodeFlowAudioFile(file: Pick<File, "name" | "size" | "type">): void {
  if (!AUDIO_TYPES.has(file.type)) {
    throw new Error("unsupported audio type; use mp3, wav, ogg, m4a, aac or webm");
  }
  if (file.size <= 0) throw new Error("audio file is empty");
  if (file.size > MAX_ASSET_AUDIO_SIZE) {
    throw new Error(
      `audio file is larger than ${Math.round(MAX_ASSET_AUDIO_SIZE / 1024 / 1024)}MB`,
    );
  }
}

function readAudioDuration(file: File): Promise<number | null> {
  return new Promise((resolve) => {
    const audio = document.createElement("audio");
    audio.preload = "metadata";
    const done = (value: number | null) => {
      URL.revokeObjectURL(audio.src);
      resolve(value);
    };
    audio.onloadedmetadata = () => {
      const seconds = Number.isFinite(audio.duration) ? Math.round(audio.duration) : null;
      done(seconds && seconds > 0 ? seconds : null);
    };
    audio.onerror = () => done(null);
    audio.src = URL.createObjectURL(file);
  });
}

export async function uploadNodeFlowAudioAsset(file: File): Promise<NodeFlowAudioUploadResult> {
  validateNodeFlowAudioFile(file);
  const contentType = file.type as (typeof ALLOWED_ASSET_MEDIA_TYPES)[number];
  const durationSeconds = await readAudioDuration(file);
  const presignResponse = await api.api.assets.presign.$post({
    json: { contentType, fileSize: file.size, filename: file.name },
  });
  const presignJson = await presignResponse.json();
  if (!presignJson.success) {
    throw new Error(presignJson.error?.message ?? "could not start the audio upload");
  }
  const presignData = presignJson.data;
  const uploadResponse = await fetch(presignData.uploadUrl, {
    method: "PUT",
    body: file,
    headers: { "Content-Type": file.type },
  });
  if (!uploadResponse.ok) throw new Error("audio upload to storage failed");
  const confirmResponse = await api.api.assets.presign.confirm.$post({
    json: {
      key: presignData.key,
      filename: file.name,
      contentType,
      fileSize: file.size,
      ...(durationSeconds ? { duration: durationSeconds } : {}),
    },
  });
  const confirmJson = await confirmResponse.json();
  if (!confirmJson.success) {
    throw new Error(confirmJson.error?.message ?? "could not save the audio asset");
  }
  return {
    url: confirmJson.data.r2Url ?? presignData.cdnUrl,
    name: file.name,
    mimeType: file.type,
    durationSeconds,
  };
}
