import {
  MAX_BUFFERED_VIDEO_REFERENCE_SIZE,
  MAX_UPLOAD_SIZE,
  mediaKeyFromUrl,
  mediaReferenceSchema,
} from "@repo/shared";
import { FormData } from "undici";
import { ApimartApiError, type ProviderFetchInit } from "./apimart-provider-http";
import { prepareImage } from "./image-processing";
import { readR2Bytes } from "./r2";
import { shrinkReferenceImage } from "./reference-image-shrink";
import { isSelfHostLocalMediaUrl } from "./resolve-upstream-media-url";

const APIMART_AUDIO_UPLOAD_LIMIT = 15 * 1024 * 1024;
const clipMimeTypes = {
  video: new Map([
    ["mp4", "video/mp4"],
    ["webm", "video/webm"],
    ["mov", "video/quicktime"],
  ]),
  audio: new Map([
    ["mp3", "audio/mpeg"],
    ["wav", "audio/wav"],
    ["m4a", "audio/mp4"],
  ]),
};
export type MediaKind = "image" | "video" | "audio";

export async function resolveApimartMediaUrl(
  value: string,
  kind: MediaKind,
  options: {
    baseUrl: string;
    apiKey: string;
    requestJson: (url: string, init: ProviderFetchInit) => Promise<unknown>;
  },
): Promise<string> {
  const url = mediaReferenceSchema.parse(value);
  if (!isSelfHostLocalMediaUrl(url)) return url;
  const key = mediaKeyFromUrl(url);
  if (!key) throw new ApimartApiError(`Invalid local ${kind} resource`);
  let file: File;
  if (kind === "image") {
    const bytes = await readR2Bytes(key, MAX_UPLOAD_SIZE);
    const image =
      (await shrinkReferenceImage(bytes)) ?? (await prepareImage(bytes, { format: "jpeg-or-png" }));
    file = new File([new Uint8Array(image.data)], `source.${image.mimeType.split("/")[1]}`, {
      type: image.mimeType,
    });
  } else {
    const extension = key.toLowerCase().split(".").pop() ?? "";
    const type = clipMimeTypes[kind].get(extension);
    if (!type)
      throw new ApimartApiError(
        `Unsupported APIMart ${kind} upload format. Use ${[...clipMimeTypes[kind].keys()].join(", ")}`,
      );
    const bytes = await readR2Bytes(
      key,
      kind === "video" ? MAX_BUFFERED_VIDEO_REFERENCE_SIZE : APIMART_AUDIO_UPLOAD_LIMIT,
    );
    file = new File([new Uint8Array(bytes)], `source.${extension}`, { type });
  }
  const form = new FormData();
  form.append("file", file);
  const uploaded = await options.requestJson(
    `${options.baseUrl}/v1/uploads/${kind}s?retention_days=3`,
    {
      method: "POST",
      headers: { Authorization: `Bearer ${options.apiKey}` },
      body: form,
    },
  );
  const staged = mediaReferenceSchema.safeParse(
    uploaded && typeof uploaded === "object" && "url" in uploaded ? uploaded.url : undefined,
  );
  if (!staged.success || isSelfHostLocalMediaUrl(staged.data))
    throw new ApimartApiError(`APIMart ${kind} upload did not return a public URL`);
  return staged.data;
}
