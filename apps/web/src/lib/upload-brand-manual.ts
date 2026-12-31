import { putRelayOnly } from "./put-upload";

export async function uploadBrandManual<T>(
  file: File,
  prepare: (fileSize: number) => Promise<{ relayUrl?: string; uploadKey?: string }>,
  parse: (source: { file: File } | { uploadKey: string }) => Promise<T>,
  put = putRelayOnly,
): Promise<T> {
  const target = await prepare(file.size).catch(() => undefined);
  if (
    target?.relayUrl &&
    target.uploadKey &&
    (await put(target.relayUrl, file, { contentType: "application/pdf" }))
  ) {
    try {
      return await parse({ uploadKey: target.uploadKey });
    } catch (error) {
      const failure = error as { status?: number; code?: string } | null;
      if (failure?.status !== 400 || failure.code !== "BRAND_MANUAL_UPLOAD_MISSING") throw error;
    }
  }
  return parse({ file });
}
