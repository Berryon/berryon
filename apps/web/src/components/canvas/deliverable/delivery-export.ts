import { fetchAsBlob } from "@/lib/download-utils";
import { createNodeFlowZip } from "@/lib/node-flow-download";
import { completeManifest } from "./delivery-state";
import type { Delivery, DeliveryAsset } from "./ledger-adapter";

const extensions: Record<string, string> = {
  "image/png": "png",
  "image/jpeg": "jpg",
  "image/webp": "webp",
  "image/avif": "avif",
  "image/gif": "gif",
};

export async function fetchSlotFile(asset: DeliveryAsset, fetchBlob = fetchAsBlob) {
  const blob = await fetchBlob(asset.url);
  const type = blob.type.split(";")[0].toLowerCase();
  const extension =
    extensions[!type || type === "application/octet-stream" ? asset.mimeType : type];
  if (!extension || !blob.size) throw new Error("Invalid image response");
  const stem = asset.filename.match(/^([a-z][a-z0-9_-]*-[1-9]\d*)\.[a-z0-9]+$/i)?.[1];
  if (!stem) throw new Error("Invalid role/index filename");
  return { fileName: `${stem}.${extension}`, blob };
}

export async function buildDeliveryZip(delivery: Delivery, fetchBlob = fetchAsBlob) {
  if (!completeManifest(delivery)) throw new Error("Incomplete result manifest");
  const files = await Promise.all(
    delivery.manifest.map((asset) => fetchSlotFile(asset, fetchBlob)),
  );
  return (await createNodeFlowZip(files)).blob;
}
