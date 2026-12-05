export async function normalizeImageFile(file: File): Promise<File | null> {
  const header = new Uint8Array(await file.slice(0, 12).arrayBuffer());
  const startsWith = (bytes: number[]) => bytes.every((byte, index) => header[index] === byte);
  let type: string;

  if (startsWith([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])) {
    type = "image/png";
  } else if (startsWith([0xff, 0xd8, 0xff])) {
    type = "image/jpeg";
  } else if (
    startsWith([0x52, 0x49, 0x46, 0x46]) &&
    [0x57, 0x45, 0x42, 0x50].every((byte, index) => header[index + 8] === byte)
  ) {
    type = "image/webp";
  } else if (
    startsWith([0x47, 0x49, 0x46, 0x38, 0x37, 0x61]) ||
    startsWith([0x47, 0x49, 0x46, 0x38, 0x39, 0x61])
  ) {
    type = "image/gif";
  } else {
    return null;
  }

  if (file.type === type) return file;
  return new File([file], file.name, { type, lastModified: file.lastModified });
}
