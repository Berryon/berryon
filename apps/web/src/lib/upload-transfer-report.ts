import { quietApi } from "./api";
import type { UploadTransfer } from "./put-upload";

export async function reportUploadTransfer(
  transfer: UploadTransfer,
  post: (input: { json: UploadTransfer }) => Promise<unknown> = (input) =>
    quietApi.api["upload-transfers"].$post(input),
): Promise<void> {
  await post({ json: transfer }).catch(() => undefined);
}
