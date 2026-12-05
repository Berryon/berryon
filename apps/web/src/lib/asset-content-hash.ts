/**
 * Content hash used to deduplicate uploads (matrix AS02).
 *
 * Hash failures are never fatal: uploads proceed without a `contentHash` and simply skip the
 * server-side duplicate reuse path.
 */
export async function hashAssetContent(blob: Blob): Promise<string | null> {
  try {
    const subtle = globalThis.crypto?.subtle;
    if (!subtle || typeof blob?.arrayBuffer !== "function") return null;
    const digest = await subtle.digest("SHA-256", await blob.arrayBuffer());
    return Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, "0")).join(
      "",
    );
  } catch {
    return null;
  }
}
