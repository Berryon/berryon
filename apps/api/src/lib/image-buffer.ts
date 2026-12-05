import { MAX_UPLOAD_SIZE } from "@repo/shared";
import { mediaResourceKey } from "./media-resource-access";
import { readR2Bytes } from "./r2";

export async function resolveImageToBuffer(imageUrl: string): Promise<Buffer> {
  return readR2Bytes(mediaResourceKey(imageUrl), MAX_UPLOAD_SIZE);
}
