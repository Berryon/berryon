/**
 * Utility functions for downloading files from the canvas.
 */

/**
 * Download a single file using fetch + blob approach.
 * Returns { success: true } on success, { success: false } on failure.
 */
export async function downloadFile(url: string, fileName: string): Promise<{ success: boolean }> {
  // For data URLs, create a direct download link
  if (url.startsWith("data:")) {
    const link = document.createElement("a");
    link.href = url;
    link.download = fileName;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    return { success: true };
  }

  // For remote URLs, fetch as blob and trigger download
  try {
    const response = await fetch(url);
    const blob = await response.blob();
    const blobUrl = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = blobUrl;
    link.download = fileName;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(blobUrl);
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
