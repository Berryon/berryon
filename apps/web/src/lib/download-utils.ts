/**
 * Utility functions for downloading files from the canvas.
 */

/**
 * Fetch a file as blob. Works with data URLs and remote URLs.
 */
async function fetchAsBlob(url: string): Promise<Blob> {
  if (url.startsWith("data:")) {
    const response = await fetch(url);
    return response.blob();
  }
  const response = await fetch(url);
  if (!response.ok) {
    throw new Error(`Failed to fetch: ${response.status}`);
  }
  return response.blob();
}

/**
 * Trigger browser download for a blob.
 */
function triggerBlobDownload(blob: Blob, fileName: string): void {
  const blobUrl = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = blobUrl;
  link.download = fileName;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(blobUrl);
}

/**
 * Download a single file using fetch + blob approach.
 * Returns { success: true } on success, { success: false } on failure.
 */
export async function downloadFile(url: string, fileName: string): Promise<{ success: boolean }> {
  try {
    const blob = await fetchAsBlob(url);
    triggerBlobDownload(blob, fileName);
    return { success: true };
  } catch (error) {
    console.error("Download failed for:", fileName, error);
    return { success: false };
  }
}

/**
 * Download a remote URL with fallback to opening in new tab if fetch fails.
 */
export async function downloadFileWithFallback(url: string, fileName: string): Promise<void> {
  const result = await downloadFile(url, fileName);
  if (!result.success) {
    // Fallback: open in new tab if fetch fails (e.g., CORS issues)
    window.open(url, "_blank");
  }
}

export interface FileToDownload {
  url: string;
  fileName: string;
}

/**
 * Download multiple files as a zip archive.
 */
export async function downloadFilesAsZip(
  files: FileToDownload[],
  zipFileName: string,
): Promise<{ success: boolean; failedCount: number }> {
  const { default: JSZip } = await import("jszip");
  const zip = new JSZip();
  let failedCount = 0;

  // Fetch all files and add to zip
  await Promise.all(
    files.map(async ({ url, fileName }) => {
      try {
        const blob = await fetchAsBlob(url);
        zip.file(fileName, blob);
      } catch (error) {
        console.error("Failed to fetch file for zip:", fileName, error);
        failedCount++;
      }
    }),
  );

  // Generate and download zip
  if (Object.keys(zip.files).length === 0) {
    return { success: false, failedCount };
  }

  try {
    const zipBlob = await zip.generateAsync({ type: "blob" });
    triggerBlobDownload(zipBlob, zipFileName);
    return { success: true, failedCount };
  } catch (error) {
    console.error("Failed to generate zip:", error);
    return { success: false, failedCount: files.length };
  }
}
