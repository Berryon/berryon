export type DownloadableLayer = {
  description?: string;
  index: number;
  name?: string;
  type: "background" | "subject";
  url: string;
};

function triggerBlobDownload(blob: Blob, fileName: string) {
  const blobUrl = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = blobUrl;
  link.download = fileName;
  document.body.appendChild(link);
  link.click();
  link.remove();
  window.setTimeout(() => URL.revokeObjectURL(blobUrl), 1000);
}

async function fetchLayerBlob(url: string) {
  const response = await fetch(url);
  if (!response.ok) throw new Error(`Layer download failed (${response.status})`);
  return response.blob();
}

export function getLayerFileName(layer: Pick<DownloadableLayer, "index" | "name" | "type">) {
  const fallback = layer.type === "background" ? "background" : `layer-${layer.index}`;
  const baseName = (layer.name?.trim() || fallback)
    .normalize("NFKD")
    .replace(/[^\w\s-]/g, "")
    .trim()
    .replace(/[\s_]+/g, "-")
    .replace(/-+/g, "-")
    .toLowerCase();
  const number = String(layer.index + 1).padStart(2, "0");
  return `${number}-${baseName || fallback}.png`;
}

export async function downloadLayerFile(layer: DownloadableLayer) {
  const blob = await fetchLayerBlob(layer.url);
  triggerBlobDownload(blob, getLayerFileName(layer));
}

export async function downloadLayerArchive(layers: DownloadableLayer[]) {
  const { default: JSZip } = await import("jszip");
  const zip = new JSZip();
  let failedCount = 0;

  await Promise.all(
    layers.map(async (layer) => {
      try {
        zip.file(getLayerFileName(layer), await fetchLayerBlob(layer.url));
      } catch {
        failedCount += 1;
      }
    }),
  );

  const downloadedLayers = layers.length - failedCount;
  if (downloadedLayers === 0) {
    throw new Error("No layers could be downloaded");
  }

  zip.file(
    "layers.json",
    JSON.stringify(
      {
        model: "Seedream 5.0 Pro Layerize",
        layerCount: layers.length,
        layers: layers.map(({ url: _url, ...layer }) => ({
          ...layer,
          fileName: getLayerFileName(layer),
        })),
      },
      null,
      2,
    ),
  );

  const archive = await zip.generateAsync({ type: "blob" });
  triggerBlobDownload(archive, "berryon-layerize-layers.zip");
  return { downloadedLayers, failedCount };
}
